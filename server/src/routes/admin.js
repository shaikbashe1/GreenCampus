import { Router } from 'express'
import QRCode from 'qrcode'
import { config } from '../config.js'
import { ACCOUNT_STATUSES, ROLES } from '../lib/constants.js'
import { badRequest, conflict, notFound } from '../lib/errors.js'
import { escapeHtml } from '../lib/html.js'
import { objectId, optionalText, parse, requireId, text, z } from '../lib/validate.js'
import { requireCampusAdmin } from '../middleware/auth.js'
import { uploadFields } from '../middleware/upload.js'
import {
  AuditLog,
  Department,
  EMAIL_STATES,
  EmailOutbox,
  IdDocument,
  Issue,
  Location,
  Notification,
  User,
} from '../models/index.js'
import { isCampusAdmin, isHod, isReporterRole, sameId } from '../services/access.js'
import { emailPasswordLink } from '../services/accountEmails.js'
import {
  hodSchema,
  isYes,
  optionalChoice,
  optionalId,
  paged,
  paging,
  parseForm,
  refuseDuplicates,
  searchIn,
} from '../services/accountForms.js'
import { announceHod, confirmReplacement, describePerson, seatHod } from '../services/accountReview.js'
import { createPasswordToken } from '../services/accountSecrets.js'
import { audit } from '../services/audit.js'
import { retryEmail, smtpReady } from '../services/email.js'
import { prepareIdCard, removePhotos, savePhoto, storeIdCard } from '../services/images.js'
import { locationView } from '../services/locationView.js'
import { disconnectUser, emitChanged } from '../services/realtime.js'
import { accountView, departmentView } from '../services/userView.js'

const router = Router()
router.use(requireCampusAdmin)

// ---- Departments ----

const countBy = async (model, match) => {
  const rows = await model.aggregate([{ $match: match }, { $group: { _id: '$department', count: { $sum: 1 } } }])
  return new Map(rows.map((row) => [String(row._id), row.count]))
}

async function departmentDetails(filter = {}) {
  const departments = await Department.find(filter).sort({ isCommonArea: 1, code: 1 })
  const ids = departments.map((department) => department._id)
  const inThese = { department: { $in: ids } }
  const [hods, people, locations, openIssues] = await Promise.all([
    User.find({ _id: { $in: departments.map((department) => department.hod).filter(Boolean) } })
      .select('+passwordHash')
      .populate('department'),
    countBy(User, { ...inThese, accountStatus: { $ne: 'deactivated' } }),
    countBy(Location, { ...inThese, active: true }),
    countBy(Issue, { ...inThese, status: { $ne: 'resolved' }, hidden: null }),
  ])
  const hodById = new Map(hods.map((hod) => [String(hod._id), hod]))
  return departments.map((department) => {
    const id = String(department._id)
    const hod = department.hod ? hodById.get(String(department.hod)) : null
    return {
      ...departmentView(department),
      hod: hod ? accountView(hod, { passwordSet: Boolean(hod.passwordHash) }) : null,
      counts: { people: people.get(id) ?? 0, locations: locations.get(id) ?? 0, openIssues: openIssues.get(id) ?? 0 },
    }
  })
}

const oneDepartment = async (id) => (await departmentDetails({ _id: id }))[0]

async function findDepartment(id) {
  const message = 'We could not find that department.'
  const department = await Department.findById(requireId(id, message))
  if (!department) throw notFound(message)
  return department
}

const departmentFields = {
  name: text('a department name', 80),
  code: z
    .string({ error: 'Enter a short code, such as CSE.' })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9&-]{2,12}$/, 'Use 2 to 12 letters or numbers, such as CSE.'),
}

async function refuseSameDepartment({ name, code }, exceptId) {
  const others = await Department.find({
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
    $or: [...(name ? [{ name }] : []), ...(code ? [{ code }] : [])],
  }).collation({ locale: 'en', strength: 2 })
  const fields = {}
  for (const other of others) {
    if (name && other.name.toLowerCase() === name.toLowerCase()) fields.name = 'A department with this name already exists.'
    if (code && other.code === code) fields.code = 'Another department already uses this code.'
  }
  const [message] = Object.values(fields)
  if (message) throw conflict(message, fields)
}

router.get('/departments', async (req, res) => res.json({ items: await departmentDetails() }))

router.post('/departments', async (req, res) => {
  const form = parse(z.object(departmentFields), req.body)
  await refuseSameDepartment(form)
  const department = await Department.create(form)
  await audit(req.user, 'Added department', `${department.name} (${department.code})`)
  emitChanged('people')
  res.status(201).json({ department: await oneDepartment(department._id) })
})

router.patch('/departments/:id', async (req, res) => {
  const department = await findDepartment(req.params.id)
  const form = parse(z.object(departmentFields).partial(), req.body)
  if (!form.name && !form.code) throw badRequest('Enter a new name or code.')
  await refuseSameDepartment(form, department._id)
  const before = `${department.name} (${department.code})`
  department.set(form)
  await department.save()
  await audit(req.user, 'Changed department', `${department.name} (${department.code})`, `It was ${before}.`)
  emitChanged('people')
  res.json({ department: await oneDepartment(department._id) })
})

router.delete('/departments/:id', async (req, res) => {
  const department = await findDepartment(req.params.id)
  if (department.isCommonArea) throw conflict('Common areas cannot be deleted. Switch off single places instead.')
  const [people, places, issues] = await Promise.all([
    User.countDocuments({ department: department._id }),
    Location.countDocuments({ department: department._id }),
    Issue.countDocuments({ department: department._id }),
  ])
  const left = [
    [people, 'account', 'accounts'],
    [places, 'place', 'places'],
    [issues, 'issue', 'issues'],
  ]
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
  if (left.length) throw conflict(`${department.code} still has ${left.join(', ')}, so it cannot be deleted.`)
  await department.deleteOne()
  await audit(req.user, 'Deleted department', `${department.name} (${department.code})`)
  emitChanged('people')
  res.json({ ok: true })
})

// ---- HODs ----

// Two forms sent at once can both pass the checks. The one the database refuses must not leave its photo behind.
async function createOrClean(photoUrl, details) {
  try {
    return await User.create(details)
  } catch (error) {
    await removePhotos(photoUrl)
    throw error
  }
}

const ADMIN_ADVICE = 'If they are approved faculty of this department, promote them instead.'

router.post('/departments/:id/hod', uploadFields({ photo: 1, idCard: 1 }), async (req, res) => {
  const department = await findDepartment(req.params.id)
  const [photo] = req.files.photo
  const [idCard] = req.files.idCard
  const { replace, ...details } = parseForm(hodSchema, req.body, {
    ...(photo ? {} : { photo: 'Add a photo of the HOD.' }),
    ...(idCard ? {} : { idCard: 'Add a photo of their college ID card.' }),
  })
  const current = await confirmReplacement(department, replace)
  await refuseDuplicates(details, { advice: ADMIN_ADVICE })
  const idJpeg = await prepareIdCard(idCard.buffer)
  const photoUrl = await savePhoto(photo.buffer, { size: 640, field: 'photo' })

  // Saved as deactivated first. The current HOD keeps their place until this account is complete.
  const candidate = await createOrClean(photoUrl, {
    ...details,
    role: 'hod',
    department: department._id,
    photo: photoUrl,
    accountStatus: 'deactivated',
    approvedBy: req.user._id,
    approvedAt: new Date(),
  })
  let seat
  try {
    await storeIdCard(candidate._id, idJpeg)
    seat = await seatHod({ department, candidateId: candidate._id, promoted: false, current })
  } catch (error) {
    await Promise.allSettled([
      User.deleteOne({ _id: candidate._id }),
      IdDocument.deleteOne({ user: candidate._id }),
      removePhotos(photoUrl),
    ])
    throw error
  }
  await announceHod({ admin: req.user, department, ...seat, promoted: false })
  emitChanged('people')
  res.status(201).json({ department: await oneDepartment(department._id) })
})

router.post('/departments/:id/hod/promote', async (req, res) => {
  const department = await findDepartment(req.params.id)
  const { userId, replace } = parse(
    z.object({ userId: objectId('Choose a faculty member from the list.'), replace: isYes }),
    req.body,
  )
  const current = await confirmReplacement(department, replace)
  const candidate = await User.findOne({
    _id: userId,
    role: 'faculty',
    accountStatus: 'active',
    department: department._id,
  })
  if (!candidate) {
    const message = `Choose an approved faculty member of ${department.code}.`
    throw badRequest(message, { userId: message })
  }
  const seat = await seatHod({ department, candidateId: candidate._id, promoted: true, current })
  await announceHod({ admin: req.user, department, ...seat, promoted: true })
  emitChanged('people')
  res.json({ department: await oneDepartment(department._id) })
})

router.delete('/departments/:id/hod', async (req, res) => {
  const department = await findDepartment(req.params.id)
  const hod = await User.findOneAndUpdate(
    { role: 'hod', department: department._id, accountStatus: 'active' },
    { $set: { accountStatus: 'deactivated' }, $inc: { sessionVersion: 1 }, $unset: { passwordToken: 1 } },
    { returnDocument: 'after' },
  ).populate('department')
  if (!hod) throw notFound(`${department.code} has no HOD.`)
  disconnectUser(hod._id)
  await Department.updateOne({ _id: department._id }, { $set: { hod: null } })
  await audit(req.user, 'Removed HOD', describePerson(hod), 'The account was deactivated.')
  emitChanged('people')
  res.json({ department: await oneDepartment(department._id) })
})

router.get('/departments/:id/faculty', async (req, res) => {
  const department = await findDepartment(req.params.id)
  const faculty = await User.find({ role: 'faculty', accountStatus: 'active', department: department._id })
    .sort({ name: 1 })
    .populate('department')
  res.json({ items: faculty.map((user) => accountView(user)) })
})

// ---- Locations ----

const locationFields = {
  block: text('a block, such as IT Block', 60),
  floor: text('a floor, such as 2nd floor', 40),
  name: text('a room or spot, such as Lab 2', 60),
}

async function findLocation(id) {
  const message = 'We could not find that place.'
  const location = await Location.findById(requireId(id, message)).populate('department')
  if (!location) throw notFound(message)
  return location
}

async function refuseSamePlace({ department, block, floor, name }, exceptId) {
  const other = await Location.findOne({
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
    department,
    block,
    floor,
    name,
  }).collation({ locale: 'en', strength: 2 })
  if (!other) return
  const message = other.active
    ? 'This place is already on the list.'
    : 'This place is on the list but switched off. Switch it on instead.'
  throw conflict(message, { name: message })
}

const placeName = (location) => `${locationView(location).label} (${location.department?.code ?? 'no department'})`

router.get('/locations', async (req, res) => {
  const { department } = parse(z.object({ department: optionalId }), req.query)
  const locations = await Location.find(department ? { department } : {})
    .sort({ block: 1, floor: 1, name: 1 })
    .populate('department')
  const rows = await Issue.aggregate([
    { $match: { location: { $in: locations.map((location) => location._id) }, hidden: null } },
    { $group: { _id: '$location', count: { $sum: 1 } } },
  ])
  const counts = new Map(rows.map((row) => [String(row._id), row.count]))
  res.json({
    items: locations.map((location) => ({
      ...locationView(location),
      department: departmentView(location.department),
      issueCount: counts.get(String(location._id)) ?? 0,
    })),
  })
})

router.post('/locations', async (req, res) => {
  const form = parse(z.object({ department: objectId('Choose a department from the list.'), ...locationFields }), req.body)
  if (!(await Department.exists({ _id: form.department }))) {
    const message = 'Choose a department from the list.'
    throw badRequest(message, { department: message })
  }
  await refuseSamePlace(form)
  const location = await Location.create(form)
  await location.populate('department')
  await audit(req.user, 'Added place', placeName(location))
  emitChanged('people')
  res.status(201).json({ location: { ...locationView(location), department: departmentView(location.department), issueCount: 0 } })
})

router.patch('/locations/:id', async (req, res) => {
  const location = await findLocation(req.params.id)
  const form = parse(
    z.object({ ...locationFields, active: z.boolean({ error: 'Choose on or off.' }) }).partial(),
    req.body,
  )
  const before = placeName(location)
  const wasActive = location.active
  location.set(form)
  await refuseSamePlace({ ...location.toObject(), department: location.department._id }, location._id)
  await location.save()
  const after = placeName(location)
  if (before !== after) await audit(req.user, 'Changed place', after, `It was ${before}.`)
  if (wasActive !== location.active) await audit(req.user, location.active ? 'Switched on place' : 'Switched off place', after)
  emitChanged('people')
  const issueCount = await Issue.countDocuments({ location: location._id, hidden: null })
  res.json({ location: { ...locationView(location), department: departmentView(location.department), issueCount } })
})

router.delete('/locations/:id', async (req, res) => {
  const location = await findLocation(req.params.id)
  // Hidden issues count here too: their history still needs the name of the place.
  const inUse = await Issue.exists({ location: location._id })
  if (inUse) {
    location.active = false
    await location.save()
  } else {
    await location.deleteOne()
  }
  await audit(
    req.user,
    inUse ? 'Switched off place' : 'Deleted place',
    placeName(location),
    inUse ? 'It has past issues, so it was switched off instead of deleted.' : undefined,
  )
  emitChanged('people')
  res.json({ removed: inUse ? 'switched_off' : 'deleted' })
})

// ---- Users ----

const usersSchema = z.object({
  q: optionalText(100),
  role: optionalChoice(ROLES),
  department: optionalId,
  status: optionalChoice(ACCOUNT_STATUSES),
  ...paging,
})

const withPasswordState = (user) => accountView(user, { passwordSet: Boolean(user.passwordHash) })
const NO_USER = 'We could not find that account.'

async function findUser(id) {
  const user = await User.findById(requireId(id, NO_USER)).select('+passwordHash').populate('department')
  if (!user) throw notFound(NO_USER)
  return user
}

router.get('/users', async (req, res) => {
  const { q, role, department, status, page, limit } = parse(usersSchema, req.query)
  const { docs, ...rest } = await paged(
    User,
    {
      ...(role ? { role } : {}),
      ...(department ? { department } : {}),
      ...(status ? { accountStatus: status } : {}),
      ...searchIn(['name', 'email', 'collegeEmail', 'mobile', 'rollNo', 'regNo'], q),
    },
    { page, limit, sort: { name: 1, _id: 1 }, populate: 'department', select: '+passwordHash' },
  )
  res.json({ items: docs.map(withPasswordState), ...rest })
})

router.post('/users/:id/deactivate', async (req, res) => {
  const user = await findUser(req.params.id)
  if (sameId(user, req.user)) throw conflict('You cannot deactivate your own account.')
  if (isCampusAdmin(user)) throw conflict('The campus admin account cannot be deactivated.')
  const updated = await User.findOneAndUpdate(
    { _id: user._id, accountStatus: { $ne: 'deactivated' } },
    { $set: { accountStatus: 'deactivated' }, $inc: { sessionVersion: 1 }, $unset: { passwordToken: 1 } },
    { returnDocument: 'after' },
  )
    .select('+passwordHash')
    .populate('department')
  if (!updated) throw conflict(`${user.name}'s account is already deactivated.`)
  disconnectUser(updated._id)
  await Department.updateMany({ hod: updated._id }, { $set: { hod: null } })
  await audit(req.user, 'Deactivated account', describePerson(updated))
  emitChanged('people')
  res.json({ user: withPasswordState(updated) })
})

router.post('/users/:id/reactivate', async (req, res) => {
  const user = await findUser(req.params.id)
  if (user.accountStatus !== 'deactivated') throw conflict(`${user.name}'s account is not deactivated.`)
  const taken = isHod(user)
    ? await User.findOne({ role: 'hod', department: user.department?._id, accountStatus: 'active' })
    : null
  const seatTaken = (name) =>
    conflict(`${name} is the HOD of ${user.department?.code} now. A department can have only one HOD.`)
  if (taken) throw seatTaken(taken.name)

  // Someone who was never approved goes back to waiting, so this is not a way around the ID check.
  const accountStatus = user.approvedAt || isHod(user) ? 'active' : 'pending_approval'
  let updated
  try {
    updated = await User.findOneAndUpdate(
      { _id: user._id, accountStatus: 'deactivated' },
      { $set: { accountStatus } },
      { returnDocument: 'after' },
    )
      .select('+passwordHash')
      .populate('department')
  } catch (error) {
    if (error?.code === 11000) throw seatTaken('Someone else')
    throw error
  }
  if (!updated) throw conflict(`${user.name}'s account is not deactivated.`)
  if (isHod(updated)) {
    await Department.updateOne({ _id: updated.department._id }, { $set: { hod: updated._id } })
  }
  await audit(req.user, 'Reactivated account', describePerson(updated))
  emitChanged('people')
  res.json({ user: withPasswordState(updated) })
})

router.post('/users/:id/password-link', async (req, res) => {
  const user = await findUser(req.params.id)
  if (isCampusAdmin(user)) throw conflict('Use "Change password" for your own account.')
  if (user.accountStatus === 'deactivated') throw conflict('Reactivate this account before sending a link.')
  await emailPasswordLink(user, await createPasswordToken(user._id))
  await audit(req.user, 'Sent password link', describePerson(user))
  res.json({ user: withPasswordState(user) })
})

// A rejected or fake sign-up would otherwise hold on to someone else's roll number, mobile or email for good.
// Approved people are never deleted, only deactivated, so the history of their issues stays readable.
router.delete('/users/:id', async (req, res) => {
  const user = await findUser(req.params.id)
  const refuse = () => conflict(`${user.name} was approved before, so this account can only be deactivated.`)
  if (!isReporterRole(user) || user.approvedAt) throw refuse()
  const deleted = await User.findOneAndDelete({
    _id: user._id,
    role: { $in: ['student', 'faculty'] },
    accountStatus: { $ne: 'active' },
    approvedAt: null,
  })
  if (!deleted) throw refuse()
  disconnectUser(deleted._id)
  await Promise.all([
    IdDocument.deleteOne({ user: user._id }),
    Notification.deleteMany({ user: user._id }),
    removePhotos(deleted.photo),
  ])
  await audit(req.user, 'Deleted account', describePerson(user), 'It was never approved.')
  emitChanged('people')
  res.json({ ok: true })
})

// ---- Audit log ----

router.get('/audit', async (req, res) => {
  const { q, page, limit } = parse(z.object({ q: optionalText(100), ...paging }), req.query)
  const { docs, ...rest } = await paged(AuditLog, searchIn(['actorName', 'action', 'target', 'note'], q), {
    page,
    limit,
    sort: { createdAt: -1, _id: -1 },
  })
  res.json({
    items: docs.map((entry) => ({
      id: String(entry._id),
      actorName: entry.actorName ?? null,
      action: entry.action,
      target: entry.target,
      note: entry.note ?? null,
      createdAt: entry.createdAt,
    })),
    ...rest,
  })
})

// ---- Email outbox ----

const emailView = (entry) => ({
  id: String(entry._id),
  to: entry.to,
  subject: entry.subject,
  state: entry.state,
  error: entry.error ?? null,
  attempts: entry.attempts,
  sensitive: Boolean(entry.sensitive),
  createdAt: entry.createdAt,
  sentAt: entry.sentAt ?? null,
})

// Emails carry photos inside them as "cid:". In the browser those need the real address.
const emailWithBody = (entry) => ({
  ...emailView(entry),
  html: entry.attachments.reduce(
    (html, { cid, url }) => html.replaceAll(`"cid:${cid}"`, `"${escapeHtml(url)}"`),
    entry.html,
  ),
})

const NO_EMAIL = 'We could not find that email.'
async function findEmail(id) {
  const entry = await EmailOutbox.findById(requireId(id, NO_EMAIL))
  if (!entry) throw notFound(NO_EMAIL)
  return entry
}

router.get('/outbox', async (req, res) => {
  const { state, page, limit } = parse(z.object({ state: optionalChoice(EMAIL_STATES), ...paging }), req.query)
  const { docs, ...rest } = await paged(EmailOutbox, state ? { state } : {}, {
    page,
    limit,
    sort: { createdAt: -1, _id: -1 },
    select: '-html',
  })
  res.json({ items: docs.map(emailView), ...rest, smtpReady: smtpReady() })
})

router.get('/outbox/:id', async (req, res) => res.json({ email: emailWithBody(await findEmail(req.params.id)) }))

const STILL_SENDING_MS = 60 * 1000

router.post('/outbox/:id/retry', async (req, res) => {
  const entry = await findEmail(req.params.id)
  if (entry.sensitive) throw conflict('This email held a login code, so it cannot be sent again. Log in again to get a new code.')
  if (entry.state === 'sent') throw conflict('This email was already sent.')
  // An email still marked "queued" after a minute was cut off by a restart, so it may be sent again.
  if (entry.state === 'queued' && Date.now() - entry.updatedAt.getTime() < STILL_SENDING_MS) {
    throw conflict('This email is being sent right now. Check again in a minute.')
  }
  const retried = await retryEmail(entry)
  if (!retried) throw conflict('This email is already being sent again.')
  res.json({ email: emailWithBody(retried) })
})

// ---- QR sheet ----

router.get('/qr', async (req, res) => {
  const { department } = parse(z.object({ department: optionalId }), req.query)
  const locations = await Location.find({ active: true, ...(department ? { department } : {}) })
    .sort({ block: 1, floor: 1, name: 1 })
    .populate('department')
  const items = await Promise.all(
    locations.map(async (location) => {
      const url = `${config.publicUrl}/report?loc=${location._id}`
      const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
      return {
        location: locationView(location),
        department: departmentView(location.department),
        url,
        image: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
      }
    }),
  )
  items.sort((a, b) => (a.department?.code ?? '').localeCompare(b.department?.code ?? ''))
  res.json({ publicUrl: config.publicUrl, items })
})

export default router
