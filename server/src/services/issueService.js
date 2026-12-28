import mongoose from 'mongoose'
import { config } from '../config.js'
import { CATEGORIES, CATEGORY_LABELS, SEVERITIES } from '../lib/constants.js'
import { HttpError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js'
import { objectId, optionalText, parse, text, z } from '../lib/validate.js'
import { Issue, Location, User, computePriority, nextIssueCode, recomputePriorityStage } from '../models/index.js'
import { withTransaction } from '../lib/transaction.js'
import { isCampusAdmin, sameId } from './access.js'
import { audit } from './audit.js'
import { removePhotos, savePhoto, savePhotos } from './images.js'
import {
  emailMovedIssue,
  emailNewIssue,
  emailReopened,
  emailResolved,
  emailWorkStarted,
  placeOf,
} from './issueEmails.js'
import { scopeFor } from './issueFilters.js'
import { ISSUE_POPULATE } from './issueView.js'
import { notify } from './notify.js'
import { closeTasks } from './taskClose.js'
import { emitChanged } from './realtime.js'

const NOT_RESOLVED = { $ne: 'resolved' }
const MISSING = 'We could not find that issue. It may have been moved or removed.'
const linkTo = (issue) => `/issues/${issue._id}`

const deadline = (severity, from = new Date()) => new Date(from.getTime() + config.overdueMinutes[severity] * 60_000)

const entry = (user, action, extra = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  actor: user._id,
  actorRole: user.role,
  action,
  at: new Date(),
  ...extra,
})

// The change is already saved by now, so a failed message is logged instead of failing the request.
async function tell(work) {
  try {
    await work()
  } catch (error) {
    console.error('[issues] could not send a notification', error)
  }
}

// Finds an issue by id or code. Anything this person may not see looks exactly like a missing issue.
export async function findIssue(ref, user) {
  const value = typeof ref === 'string' ? ref.trim() : ''
  let match
  if (/^[0-9a-f]{24}$/i.test(value)) match = { _id: value }
  else if (/^GC-\d{1,12}$/i.test(value)) match = { code: value.toUpperCase() }
  else throw notFound(MISSING)
  const issue = await Issue.findOne({ ...scopeFor(user), ...match }).populate(ISSUE_POPULATE)
  if (!issue) throw notFound(MISSING)
  return issue
}

// Applies one change only if the issue is still in the expected state. Two clicks cannot both succeed.
async function change(issue, user, expected, update, { explain, audit: record, ...options } = {}) {
  const changed = await Issue.findOneAndUpdate({ ...scopeFor(user), _id: issue._id, ...expected }, update, {
    returnDocument: 'after',
    runValidators: !Array.isArray(update),
    ...options,
  }).populate(ISSUE_POPULATE)
  // Part of the same transaction when there is one, so the entry and the change stand or fall together.
  if (changed && record) await record()
  if (!changed) {
    // Throws 404 if it has gone, otherwise says why the change no longer applies.
    const current = await findIssue(String(issue._id), user)
    throw explain?.(current) ?? conflict('This issue has just changed. Check its status and try again.')
  }
  emitChanged('issues')
  return changed
}

// A second click loses the race after its photo was saved, so that photo is cleared before the 409 goes out.
const dropPhoto = (photo) => async (error) => {
  await removePhotos(photo)
  throw error
}

// The HOD of the department, or the campus admin for common areas and departments without an HOD.
export async function managerOf(department) {
  if (!department.isCommonArea) {
    const hod = await User.findOne({ role: 'hod', accountStatus: 'active', department: department._id })
    if (hod) return { user: hod, label: 'HOD' }
  }
  return { user: await findCampusAdmin(), label: 'campus admin' }
}

export const findCampusAdmin = () => User.findOne({ role: 'campus_admin', accountStatus: 'active' })

// Someone who left the campus system keeps their history but gets no more email.
const activeReporter = (issue) => User.findOne({ _id: issue.reporter?._id ?? issue.reporter, accountStatus: 'active' })

const reportSchema = z.object({
  location: objectId('Choose the block, floor and room.'),
  exactSpot: optionalText(120),
  category: z.enum(CATEGORIES, { error: 'Choose a category.' }),
  severity: z.enum(SEVERITIES, { error: 'Choose how serious it is.' }),
  description: text('a short description', 1000),
})

export async function reportIssue(user, body, files) {
  // Check the photo together with the other fields, so everything missing shows at once.
  let data
  let fields = {}
  try {
    data = parse(reportSchema, body)
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
    fields = { ...error.fields }
  }
  if (files.length === 0) fields.photos = 'Add a photo of the problem.'
  if (Object.keys(fields).length) throw badRequest('Check the highlighted fields and try again.', fields)

  const location = await Location.findOne({ _id: data.location, active: { $ne: false } }).populate('department')
  if (!location?.department) {
    const message = 'That place is no longer in the list. Choose another one.'
    throw badRequest(message, { location: message })
  }

  // Photos are saved first because storing them cannot be undone by a transaction.
  const beforePhotos = await savePhotos(files, { field: 'photos' })
  let created
  try {
    created = await withTransaction(async (session) => {
      // Taking the number and creating the issue together, so a failure here never uses up a number.
      const code = await nextIssueCode(session)
      const [made] = await Issue.create(
        [
          {
            ...data,
            reporter: user._id,
            department: location.department._id,
            location: location._id,
            beforePhotos,
            priority: computePriority({ severity: data.severity }),
            dueAt: deadline(data.severity),
            history: [entry(user, 'reported')],
            code,
          },
        ],
        { session },
      )
      return made
    })
  } catch (error) {
    await removePhotos(beforePhotos)
    throw error
  }
  const issue = await created.populate(ISSUE_POPULATE)
  emitChanged('issues')

  const manager = await managerOf(location.department)
  await tell(async () => {
    await notify(manager.user, {
      issue,
      link: linkTo(issue),
      text: `New issue ${issue.code}: ${CATEGORY_LABELS[issue.category]} at ${placeOf(issue)}.`,
    })
    await emailNewIssue(issue, manager.user)
    const faculty = await User.find({
      role: 'faculty',
      accountStatus: 'active',
      department: location.department._id,
      _id: { $ne: user._id },
    }).select('_id')
    await notify(faculty, {
      issue,
      link: linkTo(issue),
      text: `Can you verify ${issue.code}? ${CATEGORY_LABELS[issue.category]} at ${placeOf(issue)}.`,
    })
  })
  return { issue, notified: manager.label }
}

// "Me too" and "Verify" work the same way: one each, never on your own report, only while it is open.
async function react(ref, user, { role, list, action, wrongRole, ownReport, repeated }) {
  const issue = await findIssue(ref, user)
  if (user.role !== role) throw forbidden(wrongRole)
  if (sameId(issue.reporter, user)) throw forbidden(ownReport)
  return change(
    issue,
    user,
    { status: NOT_RESOLVED, reporter: { $ne: user._id }, [list]: { $ne: user._id } },
    [
      {
        $set: {
          [list]: { $concatArrays: [`$${list}`, [user._id]] },
          history: { $concatArrays: ['$history', [entry(user, action)]] },
          updatedAt: new Date(),
        },
      },
      recomputePriorityStage,
    ],
    {
      updatePipeline: true,
      explain: (current) =>
        current[list].some((id) => sameId(id, user))
          ? conflict(repeated)
          : conflict('This issue is already resolved.'),
    },
  )
}

export const supportIssue = (ref, user) =>
  react(ref, user, {
    role: 'student',
    list: 'supporters',
    action: 'supported',
    wrongRole: 'Only students can tap Me too.',
    ownReport: 'This is your own report, so you cannot tap Me too.',
    repeated: 'You have already tapped Me too on this issue.',
  })

export const verifyIssue = (ref, user) =>
  react(ref, user, {
    role: 'faculty',
    list: 'verifiers',
    action: 'verified',
    wrongRole: 'Only faculty can verify an issue.',
    ownReport: 'This is your own report, so another faculty member must verify it.',
    repeated: 'You have already verified this issue.',
  })

export async function startWork(ref, user) {
  const issue = await findIssue(ref, user)
  const started = await change(
    issue,
    user,
    { status: 'pending' },
    { $set: { status: 'in_progress' }, $push: { history: entry(user, 'started') } },
    {
      explain: (current) =>
        conflict(current.status === 'resolved' ? 'This issue is already resolved.' : 'Work has already started on this issue.'),
    },
  )
  await tell(async () => {
    const link = linkTo(started)
    const place = `${CATEGORY_LABELS[started.category]} at ${placeOf(started)}`
    await notify(started.reporter, { issue: started, link, text: `Work has started on your issue ${started.code}: ${place}.` })
    await notify(started.supporters, { issue: started, link, text: `Work has started on ${started.code}, which you supported: ${place}.` })
    await emailWorkStarted(started, await activeReporter(started))
  })
  return started
}

const resolveSchema = z.object({ remark: text('a short remark about what was done', 500) })

export async function resolveIssue(ref, user, body, files) {
  const issue = await findIssue(ref, user)
  const explain = (current) =>
    conflict(current.status === 'pending' ? 'Start work before you mark this resolved.' : 'This issue is already resolved.')
  if (issue.status !== 'in_progress') throw explain(issue)

  let fields = {}
  let data
  try {
    data = parse(resolveSchema, body)
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
    fields = { ...error.fields }
  }
  if (files.length === 0) fields.photo = 'Add a photo of the finished work.'
  if (Object.keys(fields).length) throw badRequest('Add an "after" photo and a short remark.', fields)

  const photo = await savePhoto(files[0].buffer, { field: 'photo' })
  const resolved = await change(
    issue,
    user,
    { status: 'in_progress' },
    {
      $set: { status: 'resolved', resolvedBy: user._id, resolvedAt: new Date() },
      $unset: { rating: 1 },
      $push: { afterPhotos: photo, history: entry(user, 'resolved', { note: data.remark, photo }) },
    },
    { explain },
  ).catch(dropPhoto(photo))
  await closeTasks(resolved._id)
  await tell(async () => {
    await notify([resolved.reporter, ...resolved.supporters], {
      issue: resolved,
      link: linkTo(resolved),
      text: 'Your issue is fixed. Please check it and rate the work.',
    })
    await emailResolved(resolved, await activeReporter(resolved), data.remark)
  })
  return resolved
}

const categorySchema = z.object({ category: z.enum(CATEGORIES, { error: 'Choose a category.' }) })

export async function setCategory(ref, user, body) {
  const issue = await findIssue(ref, user)
  const { category } = parse(categorySchema, body)
  const explain = (current) =>
    current.status === 'resolved' ? conflict('This issue is already resolved, so its category stays as it is.') : undefined
  if (issue.status === 'resolved') throw explain(issue)
  if (issue.category === category) return issue
  return change(
    issue,
    user,
    { status: NOT_RESOLVED, category: issue.category },
    {
      $set: { category },
      $push: {
        history: entry(user, 'category_changed', {
          note: `Changed from ${CATEGORY_LABELS[issue.category]} to ${CATEGORY_LABELS[category]}`,
        }),
      },
    },
    { explain },
  )
}

const remarkSchema = z.object({ note: text('a remark', 500) })

export async function addRemark(ref, user, body) {
  const issue = await findIssue(ref, user)
  const { note } = parse(remarkSchema, body)
  return change(issue, user, {}, { $push: { history: entry(user, 'remark', { note }) } })
}

const hideSchema = z.object({
  kind: z.enum(['duplicate', 'spam'], { error: 'Choose duplicate or spam.' }),
  reason: text('a reason', 300),
})

export async function hideIssue(ref, user, body) {
  const issue = await findIssue(ref, user)
  const { kind, reason } = parse(hideSchema, body)
  // An HOD cannot remove finished work, so a poor rating stays in the figures. The campus admin can take down abuse.
  const allowed = isCampusAdmin(user) ? {} : { status: NOT_RESOLVED }
  const explain = () => conflict('This issue is already resolved, so only the campus admin can remove it.')
  if (issue.status === 'resolved' && !isCampusAdmin(user)) throw explain()

  const now = new Date()
  // Hiding the issue and recording why are one change, so the log can never disagree with the issue.
  const hidden = await withTransaction(async (session) => {
    const gone = await Issue.findOneAndUpdate(
      { ...scopeFor(user), _id: issue._id, ...allowed },
      {
        $set: { hidden: { by: user._id, kind, reason, at: now } },
        $push: { history: entry(user, 'hidden', { note: `${kind === 'spam' ? 'Spam' : 'Duplicate'}: ${reason}`, at: now }) },
      },
      { returnDocument: 'after', session },
    )
    if (!gone) return null
    await audit(
      user,
      kind === 'spam' ? 'Issue marked as spam' : 'Issue marked as duplicate',
      `${issue.code} (${CATEGORY_LABELS[issue.category]} at ${placeOf(issue)})`,
      reason,
      session,
    )
    return gone
  })
  if (!hidden) {
    await findIssue(ref, user)
    throw explain()
  }
  await closeTasks(issue._id)
  emitChanged('issues')
  await tell(async () => {
    await notify(issue.reporter, {
      issue,
      // The issue itself can no longer be opened, so this goes to the person's own list.
      link: '/my-reports',
      text: `Your report ${issue.code} was closed as ${kind === 'spam' ? 'spam' : 'a duplicate'}. Reason: ${reason}`,
    })
  })
}

// The reporter takes back their own report, only before anyone has started work on it.
export async function cancelIssue(ref, user) {
  const issue = await findIssue(ref, user)
  if (!sameId(issue.reporter, user)) throw forbidden('Only the person who reported this can cancel it.')
  const explain = () => conflict('Work has already started, so this report can no longer be cancelled.')
  if (issue.status !== 'pending') throw explain()
  const now = new Date()
  await change(
    issue,
    user,
    { status: 'pending', reporter: user._id },
    {
      $set: { hidden: { by: user._id, kind: 'cancelled', reason: 'Cancelled by the reporter', at: now } },
      $push: { history: entry(user, 'hidden', { note: 'Cancelled by the reporter', at: now }) },
    },
    { explain },
  )
  await closeTasks(issue._id)
}

const moveSchema = z.object({ location: objectId('Choose the correct place.'), note: optionalText(300) })

export async function moveIssue(ref, user, body) {
  const issue = await findIssue(ref, user)
  if (!isCampusAdmin(user)) throw forbidden('Only the campus admin can move an issue to another place.')
  const data = parse(moveSchema, body)
  const explain = (current) =>
    current.status === 'resolved' ? conflict('This issue is already resolved, so it cannot be moved.') : undefined
  if (issue.status === 'resolved') throw explain(issue)

  const target = await Location.findOne({ _id: data.location, active: { $ne: false } }).populate('department')
  const wrongPlace = (message) => badRequest(message, { location: message })
  if (!target?.department) throw wrongPlace('That place is no longer in the list. Choose another one.')
  if (sameId(target, issue.location)) throw wrongPlace('The issue is already at this place. Choose a different one.')

  const from = `${issue.department.name}, ${placeOf(issue)}`
  const to = `${target.department.name}, ${placeOf({ location: target })}`
  // Moving the issue and recording the move are one change, so the log always matches where it went.
  const moved = await withTransaction((session) =>
    change(
      issue,
      user,
      { status: NOT_RESOLVED, location: issue.location._id },
      {
        $set: { location: target._id, department: target.department._id },
        $push: {
          history: entry(user, 'moved', { note: `From ${from} to ${to}${data.note ? `. ${data.note}` : ''}` }),
        },
      },
      { explain, session, audit: () => audit(user, 'Issue moved', `${issue.code} from ${from} to ${to}`, data.note, session) },
    ),
  )
  await tell(async () => {
    if (sameId(issue.department, target.department)) return
    const manager = await managerOf(target.department)
    // The campus admin made this move, so there is no need to tell them about it.
    if (sameId(manager.user, user)) return
    await notify(manager.user, {
      issue: moved,
      link: linkTo(moved),
      text: `Issue ${moved.code} was moved to your department: ${CATEGORY_LABELS[moved.category]} at ${placeOf(moved)}.`,
    })
    await emailMovedIssue(moved, manager.user, from)
  })
  return moved
}

const alreadyAnswered = (current) => {
  if (current.status !== 'resolved') return conflict('This issue is not marked resolved, so there is nothing to check yet.')
  return current.rating ? conflict('You have already confirmed this fix.') : undefined
}

// Only the person who reported it answers "Is it fixed?", once for each fix.
async function findOwnResolved(ref, user) {
  const issue = await findIssue(ref, user)
  if (!sameId(issue.reporter, user)) throw forbidden('Only the person who reported this can answer.')
  const problem = alreadyAnswered(issue)
  if (problem) throw problem
  return issue
}

const awaitingAnswer = (issue, user) => ({
  status: 'resolved',
  reporter: user._id,
  rating: null,
  resolvedAt: issue.resolvedAt,
})

const starsMessage = 'Choose 1 to 5 stars.'
const confirmSchema = z.object({
  stars: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    z.number({ error: starsMessage }).int(starsMessage).min(1, starsMessage).max(5, starsMessage),
  ),
  comment: optionalText(500),
})

export async function confirmFix(ref, user, body) {
  const issue = await findOwnResolved(ref, user)
  const { stars, comment } = parse(confirmSchema, body)
  return change(
    issue,
    user,
    awaitingAnswer(issue, user),
    {
      $set: { rating: { stars, ...(comment ? { comment } : {}), at: new Date() } },
      $push: { history: entry(user, 'confirmed', { note: `Rated ${stars} out of 5${comment ? `. ${comment}` : ''}` }) },
    },
    { explain: alreadyAnswered },
  )
}

const reopenSchema = z.object({ reason: text('what is still wrong', 500) })

export async function reopenIssue(ref, user, body, files) {
  const issue = await findOwnResolved(ref, user)
  const { reason } = parse(reopenSchema, body)
  const photo = files.length ? await savePhoto(files[0].buffer, { field: 'photo' }) : undefined
  const reopened = await change(
    issue,
    user,
    awaitingAnswer(issue, user),
    {
      // A fresh deadline. escalatedAt stays, because an issue is escalated only once.
      $set: { status: 'in_progress', dueAt: deadline(issue.severity) },
      $unset: { resolvedBy: 1, resolvedAt: 1, rating: 1 },
      $inc: { reopenCount: 1 },
      $push: { history: entry(user, 'reopened', { note: reason, ...(photo ? { photo } : {}) }) },
    },
    { explain: alreadyAnswered },
  ).catch(dropPhoto(photo))
  await tell(async () => {
    const manager = await managerOf(reopened.department)
    await notify(manager.user, {
      issue: reopened,
      link: linkTo(reopened),
      text: `${reopened.code} is still broken: ${reason}`,
    })
    await emailReopened(reopened, manager.user, reason, photo)
  })
  return reopened
}
