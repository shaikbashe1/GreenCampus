import { rm } from 'node:fs/promises'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { config } from '../config.js'
import { Department, Issue, Location, Notification, User, computePriority, nextIssueCode, Worker } from '../models/index.js'
import { audit } from '../services/audit.js'
import { prepareIdCard, storeIdCard } from '../services/images.js'
import { DEMO_PEOPLE, DEPARTMENTS, ISSUES, SAMPLE_PEOPLE } from './data.js'
import { makeSampleIdCard, saveSamplePortrait, saveSampleScenes } from './sampleImages.js'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const hashPassword = (password) => bcrypt.hash(password, config.isTest ? 4 : 10)

function checkSettings() {
  const { email, password } = config.admin
  if (!email) throw new Error('Set ADMIN_EMAIL in .env, then run the seed again.')
  if (password.length < 10) throw new Error('Set ADMIN_PASSWORD in .env to 10 characters or more, then run the seed again.')
  if (config.seed.password.length < 8) throw new Error('Set SEED_PASSWORD in .env to 8 characters or more, then run the seed again.')
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

// Wipes the database this process is connected to. Only ever a database on this computer.
async function clearDatabase() {
  const hosts = mongoose.connection.getClient().options.hosts.map((address) => address.host)
  if (config.isProduction || hosts.length === 0 || !hosts.every((host) => LOCAL_HOSTS.has(host))) {
    throw new Error('--fresh deletes everything, so it only works on a database on this computer. Nothing was changed.')
  }
  // Photos of deleted issues would otherwise stay in the uploads folder for good.
  const photos = [
    ...(await User.distinct('photo')),
    ...(await Issue.distinct('beforePhotos')),
    ...(await Issue.distinct('afterPhotos')),
    ...(await Issue.distinct('history.photo')),
  ].filter((url) => typeof url === 'string' && url.startsWith('/uploads/'))

  await mongoose.connection.dropDatabase()
  await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()))
  await Promise.all([...new Set(photos)].map((url) => rm(path.join(config.uploadDir, path.basename(url)), { force: true })))
}

async function seedPlaces() {
  if (await Department.exists({})) return 0
  for (const { code, name, isCommonArea = false, blocks } of DEPARTMENTS) {
    const department = await Department.create({ code, name, isCommonArea })
    await Location.insertMany(
      Object.entries(blocks).flatMap(([block, places]) =>
        places.map(([floor, place]) => ({ department: department._id, block, floor, name: place })),
      ),
    )
  }
  return DEPARTMENTS.length
}

async function seedAdmin() {
  if (await User.exists({ role: 'campus_admin' })) return 0
  await User.create({
    name: config.admin.name,
    email: config.admin.email,
    role: 'campus_admin',
    accountStatus: 'active',
    passwordHash: await hashPassword(config.admin.password),
    mustChangePassword: true,
  })
  return 1
}

async function seedPeople(now) {
  const admin = await User.findOne({ role: 'campus_admin' })
  const departments = new Map((await Department.find()).map((department) => [department.code, department]))
  const passwordHash = await hashPassword(config.seed.password)
  const people = [
    ...DEMO_PEOPLE.map((person) => ({ ...person, email: config.seed[person.emailKey], isSample: false })),
    ...SAMPLE_PEOPLE.map((person) => ({ ...person, isSample: true })),
  ]
  const hods = new Map()
  let created = 0

  for (const [index, person] of people.entries()) {
    const department = departments.get(person.department)
    const number = person.rollNo ? { rollNo: person.rollNo } : { regNo: person.regNo }
    const taken = await User.exists({
      $or: [{ email: person.email }, { collegeEmail: person.email }, { mobile: person.mobile }, number],
    })
    const hasHod =
      person.role === 'hod' && department && (await User.exists({ role: 'hod', accountStatus: 'active', department: department._id }))
    if (!department || taken || hasHod) continue

    const joined = new Date(person.pending ? now - 3 * HOUR : now - 40 * DAY + index * HOUR)
    const user = new User({
      name: person.name,
      email: person.email,
      mobile: person.mobile,
      role: person.role,
      department: department._id,
      ...number,
      photo: person.role === 'student' ? undefined : await saveSamplePortrait(index),
      passwordHash,
      accountStatus: person.pending ? 'pending_approval' : 'active',
      approvedBy: person.pending ? undefined : (hods.get(person.department) ?? admin?._id),
      approvedAt: person.pending ? undefined : new Date(joined.getTime() + 5 * HOUR),
      isSample: person.isSample,
      createdAt: joined,
      updatedAt: joined,
    })
    await user.save({ timestamps: false })
    created += 1

    if (person.role === 'hod') {
      hods.set(person.department, user._id)
      await Department.updateOne({ _id: department._id }, { $set: { hod: user._id } })
    }
    // Approved students and faculty have no card left. A pending person and an HOD do.
    if (person.pending || person.role === 'hod') {
      const card = await makeSampleIdCard({ name: person.name, idNumber: person.rollNo ?? person.regNo, department: person.department })
      await storeIdCard(user._id, await prepareIdCard(card))
    }
  }
  return created
}

// Turns [days ago, 'HH:MM'] in campus time, or a number of hours ago, into a date.
function toDate(when, now) {
  if (typeof when === 'number') return new Date(now - when * HOUR)
  const [daysAgo, clock] = when
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: config.timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
      .formatToParts(new Date(now))
      .map(({ type, value }) => [type, Number(value)]),
  )
  const localNow = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  const offset = localNow - Math.floor(now / 1000) * 1000
  const [hours, minutes] = clock.split(':').map(Number)
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day - daysAgo, hours, minutes) - offset)
}

// The limits a real campus would use. Finished samples follow these even when .env shortens them for a demo.
const NORMAL_LIMIT = { high: 24 * HOUR, medium: 72 * HOUR, low: 7 * DAY }

function buildIssue(sample, { people, places, scenes, variants, now }) {
  const reporter = people.get(sample.by)
  const location = places.get(sample.place.join('|'))
  if (!reporter || !location) return null

  const { category, severity } = sample
  const variant = (variants[category] = (variants[category] ?? -1) + 1) % scenes[category].before.length
  const before = scenes[category].before[variant]
  const after = scenes[category].after[variant]
  const manager = people.get(`hod:${location.department}`) ?? people.get('admin')
  const student = (key) => people.get(key)

  const reported = toDate(sample.reported, now)
  const started = sample.started === undefined ? null : toDate(sample.started, now)
  const fixed = sample.fixed ? toDate(sample.fixed, now) : null
  const reopened = sample.reopened ? toDate(sample.reopened.at, now) : null
  const resolvedAt = reopened ? toDate(sample.reopened.fixed, now) : fixed

  const event = (action, actor, at, extra = {}) => ({ action, actor: actor?._id, actorRole: actor?.role, at, ...extra })
  const history = [event('reported', reporter, reported)]

  const supporters = (sample.supporters ?? []).map(student).filter(Boolean)
  const verifiers = (sample.verifiers ?? []).map(student).filter(Boolean)
  // Spread support over the time the issue was open, faculty first so the HOD sees "Verified" early.
  const openUntil = (fixed ?? new Date(now)).getTime()
  const backers = [
    ...verifiers.map((person) => ['verified', person]),
    ...supporters.map((person) => ['supported', person]),
  ]
  backers.forEach(([action, person], index) => {
    const share = (index + 1) / (backers.length + 2)
    history.push(event(action, person, new Date(reported.getTime() + (openUntil - reported.getTime()) * share)))
  })

  if (started) history.push(event('started', manager, started))
  if (sample.note) history.push(event('remark', manager, new Date(started.getTime() + 5 * MINUTE), { note: sample.note }))
  const afterPhotos = []
  if (fixed) {
    afterPhotos.push(after)
    history.push(event('resolved', manager, fixed, { note: sample.remark, photo: after }))
  }
  if (reopened) {
    afterPhotos.push(after)
    history.push(event('reopened', reporter, reopened, { note: sample.reopened.reason }))
    history.push(event('resolved', manager, resolvedAt, { note: sample.reopened.remark, photo: after }))
  }

  let rating
  if (resolvedAt && sample.rating) {
    const [stars, comment] = sample.rating
    const at = new Date(Math.min(resolvedAt.getTime() + 2 * HOUR, now - MINUTE))
    rating = { stars, comment, at }
    history.push(event('confirmed', reporter, at, { note: comment }))
  }

  // Open issues use the limits from .env, so a demo with short limits shows them as overdue.
  const limit = resolvedAt ? NORMAL_LIMIT[severity] : config.overdueMinutes[severity] * MINUTE
  const dueAt = new Date((reopened ?? reported).getTime() + limit)
  const finished = resolvedAt?.getTime() ?? now
  let escalatedAt
  if (dueAt.getTime() < finished) {
    // Already escalated, so the background check does not send emails about sample data.
    escalatedAt = new Date(dueAt.getTime() + MINUTE)
    history.push(event('escalated', null, escalatedAt))
  }

  history.sort((a, b) => a.at - b.at)
  return {
    reporter: reporter._id,
    department: location.department,
    location: location._id,
    exactSpot: sample.spot,
    category,
    severity,
    description: sample.text,
    beforePhotos: [before],
    afterPhotos,
    status: resolvedAt ? 'resolved' : started ? 'in_progress' : 'pending',
    supporters: supporters.map((person) => person._id),
    verifiers: verifiers.map((person) => person._id),
    priority: computePriority({ supporters, verifiers, severity }),
    reopenCount: reopened ? 1 : 0,
    dueAt,
    escalatedAt,
    resolvedBy: resolvedAt ? manager?._id : undefined,
    resolvedAt: resolvedAt ?? undefined,
    rating,
    history,
    isSample: true,
    createdAt: reported,
    updatedAt: history.at(-1).at,
  }
}

async function loadPeople() {
  const people = new Map()
  const known = [
    ...DEMO_PEOPLE.map((person) => [person.key, config.seed[person.emailKey]]),
    ...SAMPLE_PEOPLE.map((person) => [person.key, person.email]),
  ]
  const users = new Map((await User.find()).map((user) => [user.email, user]))
  for (const [key, address] of known) if (users.has(address)) people.set(key, users.get(address))
  for (const user of users.values()) {
    if (user.role === 'campus_admin') people.set('admin', user)
    if (user.role === 'hod' && user.accountStatus === 'active') people.set(`hod:${user.department}`, user)
  }
  return people
}

async function seedIssues(now) {
  if (await Issue.exists({ isSample: true })) return 0
  const people = await loadPeople()
  const places = new Map(
    (await Location.find()).map((place) => [[place.block, place.floor, place.name].join('|'), place]),
  )
  const scenes = await saveSampleScenes()
  const context = { people, places, scenes, variants: {}, now }
  const drafts = ISSUES.map((sample) => buildIssue(sample, context))
    .filter(Boolean)
    .sort((a, b) => a.createdAt - b.createdAt)
  for (const draft of drafts) {
    await new Issue({ ...draft, code: await nextIssueCode() }).save({ timestamps: false })
  }
  return drafts.length
}

// A few unread notices, so the bell shows how it works on the first login.
async function seedNotifications(now) {
  const people = await loadPeople()
  const issues = await Issue.find({ isSample: true }).populate('location').sort({ createdAt: -1 })
  const notices = []
  const add = (person, text, link, hoursAgo, issue) => {
    if (person) notices.push({ user: person._id, text, link, issue: issue?._id, createdAt: new Date(now - hoursAgo * HOUR) })
  }
  const place = (issue) => [issue.location.block, issue.location.floor, issue.location.name].join(', ')
  const isOpen = (issue) => issue.status !== 'resolved'
  const inDepartmentOf = (person) => (issue) => person && String(issue.department) === String(person.department)

  const student = people.get('ananya')
  const toCheck = issues.find((issue) => issue.status === 'resolved' && !issue.rating && String(issue.reporter) === String(student?._id))
  if (toCheck) add(student, `Your issue ${toCheck.code} is fixed. Please check it and rate the work.`, `/issues/${toCheck._id}`, 5, toCheck)

  for (const key of ['suresh', 'padma']) {
    const hod = people.get(key)
    const latest = issues.filter(isOpen).filter(inDepartmentOf(hod)).slice(0, 2)
    latest.forEach((issue, index) => add(hod, `New issue ${issue.code} at ${place(issue)}.`, `/issues/${issue._id}`, 2 + index * 4, issue))
  }
  const pending = await User.findOne({ accountStatus: 'pending_approval' }).populate('department')
  if (pending) {
    const reviewer = people.get(`hod:${pending.department._id}`) ?? people.get('admin')
    add(reviewer, `${pending.name} signed up and is waiting for approval.`, '/manage/approvals', 3)
  }
  const faculty = people.get('meera')
  const unverified = issues.find((issue) => isOpen(issue) && issue.verifiers.length === 0 && inDepartmentOf(faculty)(issue))
  if (unverified) add(faculty, `New issue ${unverified.code} at ${place(unverified)}. Can you verify it?`, `/issues/${unverified._id}`, 6, unverified)
  const overdue = issues.find((issue) => isOpen(issue) && issue.escalatedAt)
  if (overdue) add(people.get('admin'), `Issue ${overdue.code} at ${place(overdue)} is overdue.`, `/issues/${overdue._id}`, 8, overdue)

  for (const notice of notices) await new Notification(notice).save({ timestamps: false })
}

async function seedWorkers() {
  if (await Worker.exists({})) return 0
  const made = await Worker.insertMany(
    [
      ['Ramesh Kumar', 'plumber', '9000000101'],
      ['Suresh Babu', 'electrician', '9000000102'],
      ['Lakshmi Devi', 'cleaner', '9000000103'],
      ['Venkat Rao', 'gardener', '9000000104'],
      ['Anil Kumar', 'general', '9000000105'],
    ].map(([name, trade, phone]) => ({ name, trade, phone, email: `${trade}.sample@example.com` })),
  )
  return made.length
}

// Adds whatever is missing and leaves everything else alone. Returns how many of each were added.
export async function seed({ fresh = false } = {}) {
  checkSettings()
  if (fresh) await clearDatabase()
  const now = Date.now()
  const added = {
    departments: await seedPlaces(),
    admins: await seedAdmin(),
    people: await seedPeople(now),
    issues: await seedIssues(now),
    workers: await seedWorkers(),
  }
  if (added.issues > 0) {
    await seedNotifications(now)
    await audit(null, 'Added sample data', 'Demo departments, places, accounts and sample issues')
  }
  return { ...added, changed: Object.values(added).some((count) => count > 0) }
}

export const demoLogins = () => [
  { role: 'Student', email: config.seed.studentEmail, note: 'Approved, CSE' },
  { role: 'Student', email: config.seed.student2Email, note: 'Approved, IT' },
  { role: 'Student', email: config.seed.pendingEmail, note: 'Waiting for the CSE HOD to approve' },
  { role: 'Faculty', email: config.seed.facultyEmail, note: 'Approved, IT' },
  { role: 'HOD', email: config.seed.itHodEmail, note: 'Runs the IT department' },
  { role: 'HOD', email: config.seed.cseHodEmail, note: 'Runs the CSE department' },
]

// Puts the campus admin back to the password in .env. Returns null when there is no campus admin.
export async function resetAdminPassword() {
  if (config.admin.password.length < 10) {
    throw new Error('Set ADMIN_PASSWORD in .env to 10 characters or more, then run this again.')
  }
  const passwordHash = await hashPassword(config.admin.password)
  const admin = await User.findOneAndUpdate(
    { role: 'campus_admin' },
    {
      $set: { passwordHash, mustChangePassword: true, failedLogins: 0 },
      $unset: { lockedUntil: 1, loginCode: 1, passwordToken: 1 },
      // Ends every open session, in case someone else had got in.
      $inc: { sessionVersion: 1 },
    },
    { returnDocument: 'after' },
  )
  if (admin) await audit(null, 'Reset campus admin password', `${admin.name} (campus admin)`, 'Reset from the command line')
  return admin
}

