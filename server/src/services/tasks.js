import { createHmac, timingSafeEqual } from 'node:crypto'
import mongoose, { isValidObjectId } from 'mongoose'
import { config } from '../config.js'
import { CATEGORY_LABELS, SEVERITY_LABELS } from '../lib/constants.js'
import { HttpError, badRequest, conflict, notFound } from '../lib/errors.js'
import { withTransaction } from '../lib/transaction.js'
import { objectId, optionalText, parse, text, z } from '../lib/validate.js'
import { Issue, Task, TRADE_FOR_CATEGORY, User, Worker } from '../models/index.js'
import { emailLayout, photoAttachment, queueEmail, smtpReady } from './email.js'
import { removePhotos, savePhotos } from './images.js'
import { emailResolved, emailWorkStarted, placeOf } from './issueEmails.js'
import { ISSUE_POPULATE } from './issueView.js'
import { findIssue, managerOf } from './issueService.js'
import { notify } from './notify.js'
import { emitChanged } from './realtime.js'

const sign = (id) => createHmac('sha256', config.jwtSecret).update(`task:${id}`).digest('base64url').slice(0, 32)
// The link can be rebuilt at any time, so it is never stored.
export const taskToken = (task) => `${task._id}.${sign(task._id)}`
export const taskPath = (task) => `/task/${taskToken(task)}`

const titleCase = (value) => value[0].toUpperCase() + value.slice(1)
const named = (worker) => `${worker.name} (${titleCase(worker.trade)})`
const history = (action, note, extra = {}) => ({ _id: new mongoose.Types.ObjectId(), action, note, at: new Date(), ...extra })

async function tell(work) {
  try {
    await work()
  } catch (error) {
    console.error('[tasks] could not send a message', error)
  }
}

export const staffTaskView = (task) =>
  task && {
    id: String(task._id),
    state: task.state,
    worker: task.worker && {
      id: String(task.worker._id),
      name: task.worker.name,
      trade: task.worker.trade,
      phone: task.worker.phone ?? null,
      email: task.worker.email,
    },
    note: task.note ?? null,
    remark: task.remark ?? null,
    photos: task.photos,
    declineReason: task.declineReason ?? null,
    sendBackReason: task.sendBackReason ?? null,
    link: `${config.publicUrl}${taskPath(task)}`,
    createdAt: task.createdAt,
    startedAt: task.startedAt ?? null,
    submittedAt: task.submittedAt ?? null,
  }

const latestTask = (issueId) => Task.findOne({ issue: issueId }).sort({ createdAt: -1 }).populate('worker')

export async function taskForIssue(ref, user) {
  const issue = await findIssue(ref, user)
  return {
    task: staffTaskView(await latestTask(issue._id)) ?? null,
    suggestedTrade: TRADE_FOR_CATEGORY[issue.category],
    canAssign: issue.status !== 'resolved',
    emailReady: smtpReady(),
  }
}

async function emailWorker(issue, task, worker, { subject, title, paragraphs }) {
  const photo = issue.beforePhotos[0]
  await queueEmail({
    to: worker.email,
    subject: `${subject}: ${CATEGORY_LABELS[issue.category]} at ${placeOf(issue)} (${issue.code})`,
    html: emailLayout({
      title,
      greeting: `Hello ${worker.name},`,
      paragraphs,
      photo,
      rows: [
        ['Task', issue.code],
        ['Location', placeOf(issue)],
        ...(issue.exactSpot ? [['Exact spot', issue.exactSpot]] : []),
        ['Department', issue.department.name],
        ['Problem', CATEGORY_LABELS[issue.category]],
        ['Severity', SEVERITY_LABELS[issue.severity]],
        ['Details', issue.description],
        ...(task.note ? [['Instructions', task.note]] : []),
      ],
      button: { label: 'Open the task', path: taskPath(task) },
      footnote: 'This link is private to you. Please do not forward it.',
    }),
    attachments: photo ? [photoAttachment(photo)] : [],
  })
}

// Tells whoever forwarded the task, the department's manager and the campus admin, each once.
async function tellStaff(issue, task, { text: message, title, paragraphs, email = true }) {
  const [assigner, manager, admin] = await Promise.all([
    User.findById(task.assignedBy),
    managerOf(issue.department),
    User.findOne({ role: 'campus_admin', accountStatus: 'active' }),
  ])
  const people = new Map()
  for (const person of [assigner, manager.user, admin]) {
    if (person?.accountStatus === 'active') people.set(String(person._id), person)
  }
  await notify([...people.values()], { issue, link: `/issues/${issue._id}`, text: message })
  if (!email) return
  for (const person of people.values()) {
    await queueEmail({
      to: person.email,
      subject: `${title}: ${issue.code} at ${placeOf(issue)}`,
      html: emailLayout({
        title,
        greeting: `Hello ${person.name},`,
        paragraphs,
        rows: [
          ['Issue', issue.code],
          ['Location', placeOf(issue)],
          ['Problem', CATEGORY_LABELS[issue.category]],
        ],
        button: { label: 'Open the issue', path: `/issues/${issue._id}` },
      }),
    })
  }
}

const assignSchema = z.object({ workerId: objectId('Choose a worker from the list.'), note: optionalText(300) })

export async function assignTask(ref, user, body) {
  const issue = await findIssue(ref, user)
  const { workerId, note } = parse(assignSchema, body)
  if (issue.status === 'resolved') throw conflict('This issue is already resolved.')
  const worker = await Worker.findById(workerId)
  const refuse = (message) => conflict(message, { workerId: message })
  if (!worker) throw refuse('That worker is no longer on the list.')
  if (!worker.available) throw refuse(`${worker.name} is marked as not available. Choose someone else.`)

  let task
  try {
    task = await withTransaction(async (session) => {
      const [made] = await Task.create([{ issue: issue._id, worker: worker._id, assignedBy: user._id, note }], { session })
      await Issue.updateOne(
        { _id: issue._id },
        { $push: { history: history('assigned', `Forwarded to ${named(worker)}`, { actor: user._id, actorRole: user.role }) } },
        { session },
      )
      return made
    })
  } catch (error) {
    if (error?.code !== 11000) throw error
    throw refuse(
      error.keyPattern?.worker
        ? `${worker.name} is busy with another task. Choose someone else.`
        : 'This issue is already with a worker. Cancel that task first.',
    )
  }
  emitChanged('issues')
  await tell(async () => {
    await emailWorker(issue, task, worker, {
      subject: 'New task',
      title: 'You have a new task',
      paragraphs: ['Please open the task, accept it, visit the place and press "Start work". Add photos when you finish.'],
    })
    await notify(issue.reporter, {
      issue,
      link: `/issues/${issue._id}`,
      text: `Your issue ${issue.code} was forwarded to a ${worker.trade}.`,
    })
  })
  task.worker = worker
  return staffTaskView(task)
}

// Staff answers to the latest task: approve the work, send it back, or cancel it.
async function staffTask(ref, user, states, message) {
  const issue = await findIssue(ref, user)
  const task = await latestTask(issue._id)
  if (!task || !states.includes(task.state)) throw conflict(message)
  return { issue, task }
}

export async function approveTask(ref, user) {
  const { issue, task } = await staffTask(ref, user, ['submitted'], 'There is no finished work waiting for your check.')
  const done = await withTransaction(async (session) => {
    const claimed = await Task.findOneAndUpdate(
      { _id: task._id, state: 'submitted' },
      { $set: { state: 'approved', approvedAt: new Date(), open: false, busy: false } },
      { session, returnDocument: 'after' },
    )
    if (!claimed) return null
    return Issue.findOneAndUpdate(
      { _id: issue._id, status: { $ne: 'resolved' }, hidden: null },
      {
        $set: { status: 'resolved', resolvedBy: user._id, resolvedAt: new Date() },
        $unset: { rating: 1 },
        $push: {
          afterPhotos: { $each: [...task.photos].reverse() },
          history: history('resolved', task.remark ?? 'Work checked and approved', {
            actor: user._id,
            actorRole: user.role,
            photo: task.photos[0],
          }),
        },
      },
      { session, returnDocument: 'after' },
    ).populate(ISSUE_POPULATE)
  })
  if (!done) throw conflict('This task has just changed. Refresh and check again.')
  emitChanged('issues')
  await tell(async () => {
    await notify([done.reporter, ...done.supporters], {
      issue: done,
      link: `/issues/${done._id}`,
      text: 'Your issue is fixed. Please check it and rate the work.',
    })
    const reporter = await User.findOne({ _id: done.reporter._id, accountStatus: 'active' })
    await emailResolved(done, reporter, task.remark ?? 'Work checked and approved')
    await queueEmail({
      to: task.worker.email,
      subject: `Work approved: ${done.code}`,
      html: emailLayout({
        title: 'Your work was approved',
        greeting: `Hello ${task.worker.name},`,
        paragraphs: [`${done.code} at ${placeOf(done)} is closed. Thank you.`],
      }),
    })
  })
}

const reasonSchema = z.object({ reason: text('what still needs doing', 300) })

export async function sendBackTask(ref, user, body) {
  const { issue, task } = await staffTask(ref, user, ['submitted'], 'There is no finished work waiting for your check.')
  const { reason } = parse(reasonSchema, body)
  try {
    const changed = await Task.findOneAndUpdate(
      { _id: task._id, state: 'submitted' },
      { $set: { state: 'started', busy: true, sendBackReason: reason } },
    )
    if (!changed) throw conflict('This task has just changed. Refresh and check again.')
  } catch (error) {
    if (error?.code !== 11000) throw error
    throw conflict(`${task.worker.name} has started another task. Cancel this one and forward it to someone else.`)
  }
  await Issue.updateOne(
    { _id: issue._id },
    { $push: { history: history('sent_back', reason, { actor: user._id, actorRole: user.role }) } },
  )
  emitChanged('issues')
  await tell(() =>
    emailWorker(issue, task, task.worker, {
      subject: 'Please check your work',
      title: 'A little more is needed',
      paragraphs: [`Sent back: ${reason}`, 'Open the task, finish the work and add new photos.'],
    }),
  )
}

export async function cancelTask(ref, user) {
  const { issue, task } = await staffTask(ref, user, ['sent', 'accepted', 'started', 'submitted'], 'There is no open task to cancel.')
  await Task.updateOne({ _id: task._id, open: true }, { $set: { state: 'cancelled', open: false, busy: false } })
  await Issue.updateOne(
    { _id: issue._id },
    { $push: { history: history('remark', `Task for ${named(task.worker)} cancelled`, { actor: user._id, actorRole: user.role }) } },
  )
  emitChanged('issues')
}

// ---- The worker's side. The private link is the only key, so it is checked on every call. ----

const DEAD = 'This task link is not valid. Ask the person who sent it for a new one.'

export async function findByToken(token) {
  const [id, signature = ''] = String(token).split('.')
  const expected = isValidObjectId(id) ? Buffer.from(sign(id)) : null
  const given = Buffer.from(signature)
  if (!expected || expected.length !== given.length || !timingSafeEqual(expected, given)) throw notFound(DEAD)
  const task = await Task.findById(id).populate('worker')
  const issue = task && (await Issue.findById(task.issue).populate(ISSUE_POPULATE))
  if (!task?.worker || !issue) throw notFound(DEAD)
  return { task, issue }
}

// What a worker sees. Nothing about who reported it.
export function workerView({ task, issue }) {
  const live = task.open && !issue.hidden
  return {
    state: issue.hidden ? 'cancelled' : task.state,
    worker: { name: task.worker.name, trade: task.worker.trade },
    code: issue.code,
    ...(live || task.state === 'approved'
      ? {
          category: CATEGORY_LABELS[issue.category],
          severity: SEVERITY_LABELS[issue.severity],
          description: issue.description,
          place: placeOf(issue),
          exactSpot: issue.exactSpot ?? null,
          department: issue.department.name,
          note: task.note ?? null,
          sendBackReason: task.sendBackReason ?? null,
          remark: task.remark ?? null,
          photoCount: issue.beforePhotos.length,
          submittedCount: task.photos.length,
        }
      : {}),
  }
}

// One conditional update, so a double tap cannot apply twice.
async function move(found, from, update, message) {
  if (found.issue.hidden) throw conflict('This task was cancelled.')
  const task = await Task.findOneAndUpdate({ _id: found.task._id, state: from, open: true }, update, {
    returnDocument: 'after',
  }).populate('worker')
  if (!task) throw conflict(message)
  emitChanged('issues')
  return { ...found, task }
}

export async function acceptTask(token) {
  const found = await move(await findByToken(token), 'sent', { $set: { state: 'accepted', acceptedAt: new Date() } }, 'This task was already answered.')
  await tell(() =>
    tellStaff(found.issue, found.task, {
      text: `${named(found.task.worker)} accepted ${found.issue.code}.`,
      email: false,
    }),
  )
  return workerView(found)
}

export async function declineTask(token, body) {
  const before = await findByToken(token)
  const { reason } = parse(z.object({ reason: text('why you cannot take it', 300) }), body)
  const found = await move(
    before,
    { $in: ['sent', 'accepted'] },
    { $set: { state: 'declined', declineReason: reason, open: false, busy: false } },
    'Work has already started, so this task cannot be refused now.',
  )
  const message = `${named(found.task.worker)} cannot take ${found.issue.code}: ${reason}`
  await Issue.updateOne({ _id: found.issue._id }, { $push: { history: history('declined', message) } })
  await tell(() =>
    tellStaff(found.issue, found.task, {
      text: message,
      title: 'Task declined',
      paragraphs: [message, 'Please forward it to someone else.'],
    }),
  )
  return workerView(found)
}

export async function startTask(token) {
  const found = await move(
    await findByToken(token),
    { $in: ['sent', 'accepted'] },
    { $set: { state: 'started', startedAt: new Date() } },
    'This task has already been started or closed.',
  )
  const { issue, task } = found
  const note = `${named(task.worker)} is at the place and started work`
  const changed = await Issue.findOneAndUpdate(
    { _id: issue._id, status: 'pending' },
    { $set: { status: 'in_progress' }, $push: { history: history('started', note) } },
  )
  if (!changed) await Issue.updateOne({ _id: issue._id }, { $push: { history: history('remark', note) } })
  await tell(async () => {
    await tellStaff(issue, task, { text: `${note} on ${issue.code}.`, title: 'Work started', paragraphs: [`${note}.`] })
    const message = `Work has started on your issue ${issue.code}.`
    await notify([issue.reporter, ...issue.supporters], { issue, link: `/issues/${issue._id}`, text: message })
    if (changed) {
      issue.status = 'in_progress'
      await emailWorkStarted(issue, await User.findOne({ _id: issue.reporter._id, accountStatus: 'active' }))
    }
  })
  return workerView(found)
}

export async function submitTask(token, body, files) {
  const before = await findByToken(token)
  let remark
  let fields = {}
  try {
    remark = parse(z.object({ remark: text('what you did', 500) }), body).remark
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
    fields = { ...error.fields }
  }
  if (files.length === 0) fields.photos = 'Add at least one photo of the finished work.'
  if (Object.keys(fields).length) throw badRequest('Add a photo and a short note.', fields)
  if (before.task.state !== 'started') throw conflict('Press "Start work" first. Finished tasks cannot be sent again.')

  const photos = await savePhotos(files, { field: 'photos' })
  let found
  try {
    found = await move(
      before,
      'started',
      { $set: { state: 'submitted', submittedAt: new Date(), photos, remark, busy: false }, $unset: { sendBackReason: 1 } },
      'This task has just changed.',
    )
  } catch (error) {
    await removePhotos(photos)
    throw error
  }
  const message = `${named(found.task.worker)} finished ${found.issue.code}. Check the photos and approve.`
  await Issue.updateOne(
    { _id: found.issue._id },
    { $push: { history: history('work_submitted', `${named(found.task.worker)} sent photos of the finished work`) } },
  )
  await tell(() =>
    tellStaff(found.issue, found.task, {
      text: message,
      title: 'Work finished, please check',
      paragraphs: [message, `Their note: ${remark}`],
    }),
  )
  return workerView(found)
}
