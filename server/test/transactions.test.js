import mongoose from 'mongoose'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { forgetTransactionSupport, withTransaction } from '../src/lib/transaction.js'
import { AuditLog, Counter, Department, IdDocument, Issue, Location, User } from '../src/models/index.js'
import { approveAccount, seatHod } from '../src/services/accountReview.js'
import { hideIssue, moveIssue, reportIssue } from '../src/services/issueService.js'
import { makeDepartment, makeLocation, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let card
let reviewer
beforeAll(async () => {
  await startTestApp()
  card = await sampleImage('SAMPLE ID')
  // Only one campus admin may exist, so every test shares this one.
  reviewer = await makeUser('campus_admin')
})
afterEach(() => vi.restoreAllMocks())
afterAll(stopTestApp)

const applicant = async (department) => {
  const user = await makeUser('student', department, { accountStatus: 'pending_approval' })
  await IdDocument.create({ user: user._id, image: card })
  return user
}
const stateOf = (id) => User.findById(id).then((user) => user.accountStatus)

describe('the database can run transactions', () => {
  it('keeps nothing from a transaction that fails', async () => {
    const department = await makeDepartment('TX1')
    await expect(
      withTransaction(async (session) => {
        await Department.updateOne({ _id: department._id }, { $set: { name: 'Changed' } }, { session })
        throw new Error('forced failure')
      }),
    ).rejects.toThrow('forced failure')
    expect((await Department.findById(department._id)).name).toBe(department.name)
  })

  it('keeps everything from a transaction that finishes', async () => {
    const department = await makeDepartment('TX2')
    const name = await withTransaction(async (session) => {
      await Department.updateOne({ _id: department._id }, { $set: { name: 'Kept' } }, { session })
      return 'Kept'
    })
    expect(name).toBe('Kept')
    expect((await Department.findById(department._id)).name).toBe('Kept')
  })
})

describe('approving an account', () => {
  it('deletes the ID card and approves together', async () => {
    const department = await makeDepartment('TX3')
    const student = await applicant(department)

    const approved = await approveAccount(reviewer, student._id)
    expect(approved.accountStatus).toBe('active')
    expect(await IdDocument.exists({ user: student._id })).toBeNull()
  })

  it('leaves the account waiting, with its card, when deleting the card fails', async () => {
    const department = await makeDepartment('TX4')
    const student = await applicant(department)
    vi.spyOn(IdDocument, 'deleteOne').mockImplementation(() => {
      throw new Error('storage is down')
    })

    await expect(approveAccount(reviewer, student._id)).rejects.toThrow('storage is down')
    // Neither half may survive on its own: an approved account must never keep its ID card.
    expect(await stateOf(student._id)).toBe('pending_approval')
    expect(await IdDocument.exists({ user: student._id })).not.toBeNull()
  })
})

describe('seating an HOD', () => {
  it('replaces one HOD with another, or puts the first one back', async () => {
    const department = await makeDepartment('TX5')
    const current = await makeUser('hod', department)
    // A new HOD is saved deactivated in their department first, exactly as the admin route does it.
    const next = await makeUser('hod', department, { accountStatus: 'deactivated' })

    vi.spyOn(Department, 'updateOne').mockImplementationOnce(() => {
      throw new Error('could not write the department')
    })
    await expect(seatHod({ department, candidateId: next._id, promoted: false, current })).rejects.toThrow(
      'could not write the department',
    )
    expect(await stateOf(current._id), 'the old HOD must still be in place').toBe('active')
    expect(await stateOf(next._id), 'the new HOD must not be half seated').toBe('deactivated')
    expect(String((await Department.findById(department._id)).hod)).toBe(String(current._id))

    vi.restoreAllMocks()
    const { hod, previous } = await seatHod({ department, candidateId: next._id, promoted: false, current })
    expect(String(hod._id)).toBe(String(next._id))
    expect(String(previous._id)).toBe(String(current._id))
    expect(await stateOf(current._id)).toBe('deactivated')
    expect(await stateOf(next._id)).toBe('active')
    expect(String((await Department.findById(department._id)).hod)).toBe(String(next._id))
  })

  it('promotes approved faculty of the department', async () => {
    const department = await makeDepartment('TX7')
    const teacher = await makeUser('faculty', department)
    const { hod } = await seatHod({ department, candidateId: teacher._id, promoted: true, current: null })
    expect(hod).toMatchObject({ role: 'hod', accountStatus: 'active' })
    expect(String((await Department.findById(department._id)).hod)).toBe(String(teacher._id))
  })

  it('lets only one of two people seated at the same moment win', async () => {
    const department = await makeDepartment('TX8')
    const first = await makeUser('hod', department, { accountStatus: 'deactivated' })
    const second = await makeUser('hod', department, { accountStatus: 'deactivated' })
    const answers = await Promise.allSettled(
      [first, second].map((person) => seatHod({ department, candidateId: person._id, promoted: false, current: null })),
    )
    expect(answers.filter((answer) => answer.status === 'fulfilled')).toHaveLength(1)
    expect(await User.countDocuments({ role: 'hod', department: department._id, accountStatus: 'active' })).toBe(1)
  })
})

describe('without transaction support', () => {
  it('still approves an account, and says so once', async () => {
    const department = await makeDepartment('TX11')
    const student = await applicant(department)
    const start = vi.spyOn(mongoose, 'startSession')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    // A plain MongoDB server answers "hello" without a replica set name.
    vi.spyOn(mongoose.connection.db, 'admin').mockReturnValue({ command: async () => ({ ok: 1 }) })
    forgetTransactionSupport()

    const approved = await approveAccount(reviewer, student._id)
    expect(approved.accountStatus).toBe('active')
    expect(await IdDocument.exists({ user: student._id })).toBeNull()
    expect(start).not.toHaveBeenCalled()
    expect(warn.mock.calls.flat().join(' ')).toContain('transactions are off')

    vi.restoreAllMocks()
    forgetTransactionSupport()
  })
})

describe('an issue and its record always agree', () => {
  const photo = async () => [{ buffer: await sampleImage('PHOTO') }]
  const details = (location) => ({
    location: String(location._id),
    category: 'water',
    severity: 'low',
    description: 'Tap keeps dripping in the corner',
  })

  it('gives the issue number back when the report cannot be saved', async () => {
    const department = await makeDepartment('TXI1')
    const place = await makeLocation(department)
    const student = await makeUser('student', department)

    const before = (await Counter.findById('issue'))?.value ?? 0
    vi.spyOn(Issue, 'create').mockRejectedValueOnce(new Error('database went away'))
    await expect(reportIssue(student, details(place), await photo())).rejects.toThrow('database went away')

    // The number is only given back where transactions run; either way none of it half-happened.
    expect((await Counter.findById('issue'))?.value ?? 0).toBe(before)
    expect(await Issue.countDocuments({ reporter: student._id })).toBe(0)
  })

  it('writes the issue and its number together when all is well', async () => {
    const department = await makeDepartment('TXI2')
    const place = await makeLocation(department)
    const student = await makeUser('student', department)

    const { issue } = await reportIssue(student, details(place), await photo())
    expect(issue.code).toMatch(/^GC-\d{4}$/)
    expect((await Counter.findById('issue')).value).toBe(Number(issue.code.slice(3)))
  })

  it('leaves no record of a move that did not happen', async () => {
    const from = await makeDepartment('TXI3')
    const to = await makeDepartment('TXI4')
    const here = await makeLocation(from)
    const there = await makeLocation(to)
    const student = await makeUser('student', from)
    const admin = await User.findOne({ role: 'campus_admin' })
    const { issue } = await reportIssue(student, details(here), await photo())

    const entries = await AuditLog.countDocuments()
    vi.spyOn(AuditLog, 'create').mockRejectedValueOnce(new Error('log is full'))
    await expect(moveIssue(String(issue.id ?? issue._id), admin, { location: String(there._id) })).rejects.toThrow()

    expect(await AuditLog.countDocuments()).toBe(entries)
    const after = await Issue.findById(issue.id ?? issue._id)
    expect(String(after.location)).toBe(String(here._id))
    expect(after.history.some((step) => step.action === 'moved')).toBe(false)
  })

  it('leaves no record of a take-down that did not happen', async () => {
    const department = await makeDepartment('TXI5')
    const place = await makeLocation(department)
    const student = await makeUser('student', department)
    const admin = await User.findOne({ role: 'campus_admin' })
    const { issue } = await reportIssue(student, details(place), await photo())
    const id = String(issue.id ?? issue._id)

    const entries = await AuditLog.countDocuments()
    vi.spyOn(AuditLog, 'create').mockRejectedValueOnce(new Error('log is full'))
    await expect(hideIssue(id, admin, { kind: 'spam', reason: 'Not a real problem' })).rejects.toThrow()

    expect(await AuditLog.countDocuments()).toBe(entries)
    expect((await Issue.findById(id)).hidden).toBeNull()
  })
})
