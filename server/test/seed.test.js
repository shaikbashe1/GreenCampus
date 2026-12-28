import { afterAll, beforeAll, expect, it } from 'vitest'
import bcrypt from 'bcryptjs'
import { config } from '../src/config.js'
import { Department, EmailOutbox, IdDocument, Issue, Location, Notification, User, computePriority } from '../src/models/index.js'
import { ISSUES } from '../src/seed/data.js'
import { resetAdminPassword, seed } from '../src/seed/seed.js'
import { startTestApp, stopTestApp } from './helpers.js'

const DAY = 24 * 60 * 60 * 1000
let first

beforeAll(async () => {
  await startTestApp()
  config.admin.email = 'admin@example.com'
  config.admin.password = 'sample-admin-pass'
  config.seed.password = 'sample-pass-123'
  first = await seed()
})
afterAll(stopTestApp)

it('adds the departments, places and accounts from the brief', async () => {
  expect(first).toMatchObject({ departments: 7, admins: 1, issues: ISSUES.length, changed: true })
  expect(await Department.countDocuments({ isCommonArea: true })).toBe(1)
  for (const department of await Department.find()) expect(await Location.countDocuments({ department: department._id })).toBeGreaterThan(3)

  const admin = await User.findOne({ role: 'campus_admin' })
  expect(admin).toMatchObject({ mustChangePassword: true, accountStatus: 'active' })
  for (const code of ['CSE', 'IT']) {
    const department = await Department.findOne({ code }).populate('hod')
    expect(department.hod.role).toBe('hod')
  }
  expect(await User.countDocuments({ accountStatus: 'pending_approval' })).toBe(1)
  // Two approved students, so one can report and the other can tap Me too.
  for (const email of ['student@example.com', 'student2@example.com']) {
    expect(await User.findOne({ email })).toMatchObject({ role: 'student', accountStatus: 'active', isSample: false })
  }
})

it('keeps an ID card only for the person waiting and the HODs', async () => {
  const owners = await User.find({ _id: { $in: await IdDocument.distinct('user') } })
  expect(owners.map((user) => user.role).sort()).toEqual(['hod', 'hod', 'student'])
  expect(owners.find((user) => user.role === 'student').accountStatus).toBe('pending_approval')
})

it('makes believable issues that follow every rule of the app', async () => {
  const issues = await Issue.find().populate('supporters verifiers').sort({ createdAt: 1 })
  const now = Date.now()
  expect(new Set(issues.map((issue) => issue.status))).toEqual(new Set(['pending', 'in_progress', 'resolved']))
  expect(new Set(issues.map((issue) => issue.category)).size).toBe(5)
  expect(now - issues[0].createdAt).toBeGreaterThan(20 * DAY)
  expect(now - issues[0].createdAt).toBeLessThan(30 * DAY)

  issues.forEach((issue, index) => {
    const label = `${issue.code}: ${issue.description}`
    expect(issue.code, label).toBe(`GC-${String(index + 1).padStart(4, '0')}`)
    expect(issue.isSample, label).toBe(true)
    expect(issue.priority, label).toBe(computePriority(issue))
    expect(issue.supporters.every((person) => person.role === 'student'), label).toBe(true)
    expect(issue.verifiers.every((person) => person.role === 'faculty'), label).toBe(true)
    const backers = [...issue.supporters, ...issue.verifiers].map((person) => String(person._id))
    expect(backers, label).not.toContain(String(issue.reporter))
    expect(new Set(backers).size, label).toBe(backers.length)

    const times = issue.history.map((entry) => entry.at.getTime())
    expect(times, label).toEqual([...times].sort((a, b) => a - b))
    expect(times[0], label).toBe(issue.createdAt.getTime())
    expect(times.at(-1), label).toBeLessThanOrEqual(now)
    expect(issue.history[0].action, label).toBe('reported')

    if (issue.status === 'resolved') {
      expect(issue.afterPhotos.length, label).toBe(issue.reopenCount + 1)
      expect(issue.resolvedAt, label).toBeInstanceOf(Date)
      expect(issue.resolvedBy, label).toBeTruthy()
    } else {
      expect(issue.afterPhotos, label).toHaveLength(0)
      // Already escalated, so the background check has nothing to email about.
      if (issue.dueAt.getTime() < now) expect(issue.escalatedAt, label).toBeInstanceOf(Date)
    }
  })
})

it('shows off the insights and badges', async () => {
  const [busiest] = await Issue.aggregate([
    { $match: { category: 'water' } },
    { $group: { _id: '$location', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ])
  expect(busiest.count).toBeGreaterThanOrEqual(3)
  const resolvedBy = async (email) => Issue.countDocuments({ status: 'resolved', reporter: (await User.findOne({ email }))._id })
  expect(await resolvedBy('divya.sample@example.com')).toBeGreaterThanOrEqual(5)
  expect(await resolvedBy('student@example.com')).toBe(2)
  // One fix is waiting for the demo student to check and rate.
  const student = await User.findOne({ email: 'student@example.com' })
  expect(await Issue.countDocuments({ reporter: student._id, status: 'resolved', rating: { $exists: false } })).toBe(1)
  expect(await Notification.countDocuments({ user: student._id })).toBe(1)
})

it('sends no email and changes nothing the second time', async () => {
  const count = async () => [await User.countDocuments(), await Issue.countDocuments(), await Location.countDocuments(), await Notification.countDocuments()]
  const before = await count()
  expect(await seed()).toMatchObject({ changed: false })
  expect(await count()).toEqual(before)
  expect(await EmailOutbox.countDocuments()).toBe(0)
})

it('starts again from an empty database when asked', async () => {
  await Issue.deleteMany({ status: 'resolved' })
  await seed({ fresh: true })
  expect(await Issue.countDocuments()).toBe(ISSUES.length)
  expect((await Issue.findOne().sort({ createdAt: 1 })).code).toBe('GC-0001')
  // The rule survives the wipe because the indexes are built again.
  await expect(User.create({ name: 'Second', email: 'second@example.com', role: 'campus_admin' })).rejects.toMatchObject({ code: 11000 })
  // Rebuilding every photo takes a while on a busy laptop.
}, 90_000)

it('refuses to wipe a production database', async () => {
  const before = await Issue.countDocuments()
  config.isProduction = true
  try {
    await expect(seed({ fresh: true })).rejects.toThrow(/Nothing was changed/)
  } finally {
    config.isProduction = false
  }
  expect(await Issue.countDocuments()).toBe(before)
})

it('resets the campus admin password and ends open sessions', async () => {
  const before = await User.findOne({ role: 'campus_admin' })
  await User.updateOne({ _id: before._id }, { $set: { passwordHash: 'x', failedLogins: 5, lockedUntil: new Date(Date.now() + DAY), mustChangePassword: false } })
  await resetAdminPassword()
  const after = await User.findOne({ role: 'campus_admin' }).select('+passwordHash')
  expect(await bcrypt.compare('sample-admin-pass', after.passwordHash)).toBe(true)
  expect(after).toMatchObject({ mustChangePassword: true, failedLogins: 0, sessionVersion: before.sessionVersion + 1 })
  expect(after.lockedUntil).toBeUndefined()

  await User.deleteOne({ role: 'campus_admin' })
  expect(await resetAdminPassword()).toBeNull()
})

it('explains what is missing in .env', async () => {
  config.admin.password = 'short'
  await expect(seed()).rejects.toThrow(/ADMIN_PASSWORD/)
  config.admin.password = 'sample-admin-pass'
})
