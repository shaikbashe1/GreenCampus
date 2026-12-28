import { conflict, notFound } from '../lib/errors.js'
import { Department, IdDocument, User } from '../models/index.js'
import { departmentIdOf, isCampusAdmin } from './access.js'
import { emailApproved, emailHodAssigned, emailRejected } from './accountEmails.js'
import { createPasswordToken } from './accountSecrets.js'
import { audit } from './audit.js'
import { notify } from './notify.js'
import { disconnectUser } from './realtime.js'

const ROLE_WORDS = { student: 'student', faculty: 'faculty', hod: 'HOD', campus_admin: 'campus admin' }

// "Ravi Kumar (CSE student)", used in the audit log and notifications.
export const describePerson = (user) =>
  `${user.name} (${[user.department?.code, ROLE_WORDS[user.role]].filter(Boolean).join(' ')})`

// The account change has already been saved, so a failed notification must not look like a failed action.
export async function tell(users, message) {
  try {
    await notify(users, message)
  } catch (error) {
    console.error('[accounts] could not add a notification', error)
  }
}

// The HOD of the department, or the campus admin while it has none.
export async function reviewersFor(departmentId) {
  const hod = await User.findOne({ role: 'hod', department: departmentId, accountStatus: 'active' }).select('_id')
  if (hod) return [hod._id]
  const admin = await User.findOne({ role: 'campus_admin' }).select('_id')
  return admin ? [admin._id] : []
}

// Which applications this reviewer may see and decide.
export const reviewScope = (reviewer) => ({
  role: { $in: ['student', 'faculty'] },
  ...(isCampusAdmin(reviewer) ? {} : { department: departmentIdOf(reviewer) }),
})

async function explainMissing(reviewer, id) {
  const user = await User.findOne({ _id: id, ...reviewScope(reviewer) })
  if (!user) throw notFound('We could not find that application.')
  if (user.accountStatus === 'active') {
    // Finishes the clean-up if an earlier approval was interrupted before the card was deleted.
    await IdDocument.deleteOne({ user: user._id })
    throw conflict(`${user.name} is already approved.`)
  }
  if (user.accountStatus === 'rejected') {
    throw conflict(`${user.name} was already rejected. They can correct their details and apply again.`)
  }
  throw conflict(`${user.name}'s account has been deactivated.`)
}

export async function approveAccount(reviewer, id) {
  const user = await User.findOneAndUpdate(
    { _id: id, ...reviewScope(reviewer), accountStatus: 'pending_approval' },
    { $set: { accountStatus: 'active', approvedBy: reviewer._id, approvedAt: new Date() }, $unset: { rejectReason: 1 } },
    { returnDocument: 'after' },
  ).populate('department')
  if (!user) return explainMissing(reviewer, id)

  await IdDocument.deleteOne({ user: user._id })
  await audit(reviewer, 'Approved account', describePerson(user))
  await tell(user, {
    text:
      user.role === 'faculty'
        ? 'Your account is approved. You can now report and verify problems.'
        : 'Your account is approved. You can now report problems.',
    link: '/home',
  })
  await emailApproved(user)
  return user
}

export async function rejectAccount(reviewer, id, reason) {
  const user = await User.findOneAndUpdate(
    { _id: id, ...reviewScope(reviewer), accountStatus: 'pending_approval' },
    { $set: { accountStatus: 'rejected', rejectReason: reason } },
    { returnDocument: 'after' },
  ).populate('department')
  if (!user) return explainMissing(reviewer, id)

  await audit(reviewer, 'Rejected account', describePerson(user), reason)
  await tell(user, { text: `Your account was not approved: ${reason}`, link: '/waiting' })
  await emailRejected(user, reason)
  return user
}

// ---- HOD changes ----

// Makes this account the department's HOD. The old HOD is deactivated only now, after every check has passed,
// and is put back if a later step fails. Call announceHod() once this has succeeded.
// `current` is the HOD the campus admin agreed to replace, from confirmReplacement(). Nobody else is ever removed.
export async function seatHod({ department, candidateId, promoted, current }) {
  const justChanged = () => conflict(`The HOD of ${department.code} has just changed. Refresh the page and try again.`)
  let previous = null
  if (current) {
    previous = await User.findOneAndUpdate(
      { _id: current._id, role: 'hod', department: department._id, accountStatus: 'active' },
      { $set: { accountStatus: 'deactivated' }, $inc: { sessionVersion: 1 }, $unset: { passwordToken: 1 } },
    )
    if (!previous) throw justChanged()
    disconnectUser(previous._id)
  }
  let hod
  try {
    hod = await User.findOneAndUpdate(
      promoted
        ? { _id: candidateId, role: 'faculty', accountStatus: 'active', department: department._id }
        : { _id: candidateId, role: 'hod' },
      { $set: { role: 'hod', accountStatus: 'active' } },
      { returnDocument: 'after' },
    ).populate('department')
    if (!hod) throw conflict('That person can no longer be made HOD. Refresh the page and try again.')
    await Department.updateOne({ _id: department._id }, { $set: { hod: hod._id } })
  } catch (error) {
    try {
      // The new HOD has to step back first, because a department can hold only one active HOD.
      if (hod) await User.updateOne({ _id: hod._id }, { $set: promoted ? { role: 'faculty' } : { accountStatus: 'deactivated' } })
      if (previous) await User.updateOne({ _id: previous._id }, { $set: { accountStatus: 'active' } })
    } catch (undoError) {
      console.error(`[accounts] could not put back the HOD of ${department.code}`, undoError)
    }
    // Another assignment got there first. The unique index allows one active HOD per department.
    throw error?.code === 11000 ? justChanged() : error
  }
  return { hod, previous }
}

export async function announceHod({ admin, department, hod, previous, promoted }) {
  await audit(
    admin,
    previous ? 'Replaced HOD' : 'Assigned HOD',
    describePerson(hod),
    previous ? `${previous.name} was the HOD before and has been deactivated.` : undefined,
  )
  await tell(hod, { text: `You are now the HOD of ${department.name}.`, link: '/manage/queue' })
  await emailHodAssigned(hod, department, await createPasswordToken(hod._id), { promoted })
}

// Refuses to touch the current HOD unless the campus admin said to replace them.
export async function confirmReplacement(department, replace) {
  if (department.isCommonArea) throw conflict('Common areas have no HOD. The campus admin looks after them.')
  const current = await User.findOne({ role: 'hod', department: department._id, accountStatus: 'active' })
  if (current && !replace) {
    throw conflict(`${current.name} is the HOD of ${department.code}. Confirm that you want to replace them.`)
  }
  return current
}
