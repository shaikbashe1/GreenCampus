import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { runEscalations } from '../src/jobs/escalate.js'
import { AuditLog, Counter, EmailOutbox, Issue, Notification, User } from '../src/models/index.js'
import { csvCell } from '../src/services/issueCsv.js'
import { campusDayStart } from '../src/services/issueFilters.js'
import { makeDepartment, makeLocation, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app
let photo
const it_ = {} // everything in the IT department
const cse = {}
const common = {}
let ece
let admin
let outsider

// Signs the cookie directly, so these tests do not depend on the login route.
function as(user) {
  const token = jwt.sign({ sub: String(user._id), v: user.sessionVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: 3600,
  })
  const send = (method) => (path) => request(app)[method](`/api${path}`).set('Cookie', `gc_session=${token}`)
  return { get: send('get'), post: send('post'), patch: send('patch') }
}

const report = (user, location, extra = {}) => {
  const fields = { category: 'water', severity: 'medium', description: 'Tap leaking near the sink', ...extra }
  let call = as(user).post('/issues').field('location', String(location._id))
  for (const [key, value] of Object.entries(fields)) call = call.field(key, value)
  return call.attach('photos', photo, 'photo.jpg')
}

async function reported(user, location, extra) {
  const response = await report(user, location, extra)
  expect(response.status).toBe(201)
  return response.body.issue
}

const resolve = (user, id, remark = 'Replaced the washer') =>
  as(user).post(`/issues/${id}/resolve`).field('remark', remark).attach('photo', photo, 'after.jpg')

async function finished(user, location, extra) {
  const issue = await reported(user, location, extra)
  const hod = String(location._id) === String(cse.place._id) ? cse.hod : it_.hod
  await as(hod).post(`/issues/${issue.id}/start`).expect(200)
  await resolve(hod, issue.id).expect(200)
  return issue
}

const textsFor = async (user) => (await Notification.find({ user: user._id }).sort({ createdAt: 1 })).map((item) => item.text)
const mailTo = (user) => EmailOutbox.find({ to: user.email }).sort({ createdAt: 1 })

beforeAll(async () => {
  app = await startTestApp()
  photo = await sampleImage()
  for (const [group, code] of [[it_, 'IT'], [cse, 'CSE']]) {
    group.department = await makeDepartment(code)
    group.place = await makeLocation(group.department)
    group.hod = await makeUser('hod', group.department)
    group.student = await makeUser('student', group.department)
    group.faculty = await makeUser('faculty', group.department)
  }
  ece = { department: await makeDepartment('ECE') }
  ece.place = await makeLocation(ece.department)
  common.department = await makeDepartment('COMMON', { isCommonArea: true })
  common.place = await makeLocation(common.department, { block: 'Library', floor: 'Ground floor', name: 'Reading hall' })
  admin = await makeUser('campus_admin')
  outsider = await makeUser('student', cse.department)
})
afterAll(stopTestApp)

beforeEach(async () => {
  await Promise.all([Issue, Notification, EmailOutbox, Counter, AuditLog].map((model) => model.deleteMany({})))
})

describe('reporting', () => {
  it('creates a pending issue in the department where the problem is', async () => {
    const response = await report(cse.student, it_.place, { exactSpot: 'Second tap', severity: 'high' })
    expect(response.status).toBe(201)
    expect(response.body.notified).toBe('HOD')
    const { issue } = response.body
    expect(issue).toMatchObject({
      code: 'GC-0001',
      status: 'pending',
      priority: 5,
      severity: 'high',
      exactSpot: 'Second tap',
      isMine: true,
      verified: false,
      overdue: false,
      department: { code: 'IT' },
      location: { label: 'IT Block, 2nd floor, Lab 2' },
      reporter: { name: cse.student.name, rollNo: cse.student.rollNo },
      can: { support: false, verify: false, start: false, confirm: false, reopen: false },
    })
    expect(issue.beforePhotos).toHaveLength(1)
    expect(issue.photo).toBe(issue.beforePhotos[0])
    expect(new Date(issue.dueAt) - new Date(issue.createdAt)).toBeGreaterThan(23.9 * 3600_000)
    expect(issue.history).toMatchObject([{ action: 'reported', who: 'You' }])
  })

  it('emails the HOD with escaped text, the photo and a link, and asks faculty in the app only', async () => {
    const issue = await reported(cse.student, it_.place, { description: '<script>alert(1)</script> leak' })
    const [mail] = await mailTo(it_.hod)
    expect(mail.subject).toContain('GC-0001')
    expect(mail.html).toContain('&lt;script&gt;')
    expect(mail.html).not.toContain('<script>')
    expect(mail.html).toContain(`${config.publicUrl}/issues/${issue.id}`)
    for (const fact of ['IT Block, 2nd floor, Lab 2', 'Water leakage', 'Medium', 'cid:photo']) expect(mail.html).toContain(fact)
    expect(mail.attachments).toHaveLength(1)
    expect(await textsFor(it_.hod)).toHaveLength(1)
    expect((await textsFor(it_.faculty))[0]).toContain('verify')
    expect(await mailTo(it_.faculty)).toHaveLength(0)
    expect(await textsFor(cse.hod)).toHaveLength(0)
    expect(await textsFor(cse.faculty)).toHaveLength(0)
  })

  it('does not ask a faculty member to verify their own report', async () => {
    await reported(it_.faculty, it_.place)
    expect(await textsFor(it_.faculty)).toHaveLength(0)
  })

  it('goes to the campus admin for common areas and departments without an HOD', async () => {
    for (const place of [common.place, ece.place]) {
      const response = await report(cse.student, place)
      expect(response.body.notified).toBe('campus admin')
    }
    expect(await mailTo(admin)).toHaveLength(2)
    expect(await textsFor(admin)).toHaveLength(2)
  })

  it('lists everything that is missing at once and does not use up a number', async () => {
    const response = await as(cse.student).post('/issues').field('severity', 'huge')
    expect(response.status).toBe(400)
    expect(Object.keys(response.body.error.fields).sort()).toEqual(['category', 'description', 'location', 'photos', 'severity'])
    const notPhoto = await as(cse.student)
      .post('/issues')
      .field({ location: String(it_.place._id), category: 'water', severity: 'low', description: 'Leak' })
      .attach('photos', Buffer.from('not an image'), { filename: 'x.jpg', contentType: 'image/jpeg' })
    expect(notPhoto.status).toBe(400)
    expect(notPhoto.body.error.fields.photos).toBeTruthy()
    expect((await reported(cse.student, it_.place)).code).toBe('GC-0001')
  })

  it('refuses switched-off places, waiting accounts and staff', async () => {
    const closed = await makeLocation(it_.department, { name: 'Closed room', active: false })
    expect((await report(cse.student, closed)).body.error.fields.location).toBeTruthy()
    const waiting = await makeUser('student', cse.department, { accountStatus: 'pending_approval' })
    const refused = await report(waiting, it_.place)
    expect(refused.status).toBe(403)
    expect(refused.body.error.code).toBe('NOT_APPROVED')
    expect((await report(it_.hod, it_.place)).status).toBe(403)
    expect((await request(app).post('/api/issues')).status).toBe(401)
  })

  it('gives every report its own code when many arrive together', async () => {
    const issues = await Promise.all(Array.from({ length: 6 }, () => reported(cse.student, it_.place)))
    expect(new Set(issues.map((issue) => issue.code)).size).toBe(6)
  })
})

describe('permissions', () => {
  it("hides another department's issues from an HOD on every route", async () => {
    const issue = await reported(cse.student, it_.place)
    const hod = as(cse.hod)
    const tries = [
      hod.get(`/issues/${issue.id}`),
      hod.get(`/issues/${issue.code}`),
      hod.post(`/issues/${issue.id}/start`),
      resolve(cse.hod, issue.id),
      hod.patch(`/issues/${issue.id}`).send({ category: 'waste' }),
      hod.post(`/issues/${issue.id}/remarks`).send({ note: 'Hello' }),
      hod.post(`/issues/${issue.id}/hide`).send({ kind: 'spam', reason: 'No' }),
      hod.post(`/issues/${issue.id}/move`).send({ location: String(cse.place._id) }),
      hod.post(`/issues/${issue.id}/support`),
      hod.post(`/issues/${issue.id}/verify`),
      hod.post(`/issues/${issue.id}/confirm`).send({ stars: 5 }),
      hod.post(`/issues/${issue.id}/reopen`).field('reason', 'No'),
    ]
    for (const response of await Promise.all(tries)) expect(response.status).toBe(404)
    expect((await hod.get('/issues')).body.total).toBe(0)
    expect((await hod.get(`/issues?department=${it_.department._id}`)).body.total).toBe(0)
    expect((await Issue.findById(issue.id)).history).toHaveLength(1)
    expect((await as(it_.hod).get('/issues')).body.total).toBe(1)
  })

  it('refuses students and faculty on HOD routes', async () => {
    const issue = await reported(cse.student, it_.place)
    for (const user of [cse.student, it_.faculty]) {
      const person = as(user)
      const tries = [
        person.post(`/issues/${issue.id}/start`),
        resolve(user, issue.id),
        person.patch(`/issues/${issue.id}`).send({ category: 'waste' }),
        person.post(`/issues/${issue.id}/remarks`).send({ note: 'Hello' }),
        person.post(`/issues/${issue.id}/hide`).send({ kind: 'spam', reason: 'No' }),
        person.post(`/issues/${issue.id}/move`).send({ location: String(cse.place._id) }),
        person.get('/issues/export.csv'),
      ]
      for (const response of await Promise.all(tries)) expect(response.status).toBe(403)
    }
  })

  it('shows who reported it only to the reporter, the HOD and the campus admin', async () => {
    const issue = await reported(cse.student, it_.place)
    await as(outsider).post(`/issues/${issue.id}/support`).expect(200)
    await as(it_.faculty).post(`/issues/${issue.id}/verify`).expect(200)
    for (const user of [outsider, it_.faculty]) {
      const { body } = await as(user).get(`/issues/${issue.id}`)
      expect(body.issue.reporter).toBeNull()
      expect(JSON.stringify(body)).not.toContain(cse.student.name)
      expect(JSON.stringify(body)).not.toContain(cse.student.rollNo)
      expect(body.issue.history[0].who).toBe('The reporter')
    }
    const own = await as(cse.student).get(`/issues/${issue.id}`)
    expect(own.body.issue.history.map((entry) => entry.who)).toEqual(['You', 'A student', 'A faculty member'])
    for (const user of [it_.hod, admin]) {
      const { body } = await as(user).get(`/issues/${issue.id}`)
      expect(body.issue.reporter.name).toBe(cse.student.name)
    }
  })

  it('shows contact numbers to an HOD only for people of their own department', async () => {
    const elsewhere = await reported(cse.student, it_.place)
    const { reporter } = (await as(it_.hod).get(`/issues/${elsewhere.id}`)).body.issue
    expect(reporter).toMatchObject({ name: cse.student.name, department: { code: 'CSE' }, rollNo: null, mobile: null })
    expect((await as(it_.hod).get('/issues/export.csv')).text).not.toContain(cse.student.rollNo)

    const own = await reported(cse.student, cse.place)
    for (const [user, issue] of [[cse.hod, own], [admin, own], [admin, elsewhere], [cse.student, elsewhere]]) {
      const { body } = await as(user).get(`/issues/${issue.id}`)
      expect(body.issue.reporter).toMatchObject({ rollNo: cse.student.rollNo, mobile: cse.student.mobile })
    }
    expect((await as(cse.hod).get('/issues/export.csv')).text).toContain(cse.student.rollNo)
  })
})

describe('Me too and verify', () => {
  it('raises priority once per person and never for the reporter', async () => {
    const issue = await reported(cse.student, it_.place) // medium severity: 2 points
    const supported = await as(outsider).post(`/issues/${issue.id}/support`)
    expect(supported.body.issue).toMatchObject({ priority: 3, supportCount: 1, supportedByMe: true, can: { support: false } })
    const verified = await as(cse.faculty).post(`/issues/${issue.id}/verify`)
    expect(verified.body.issue).toMatchObject({ priority: 6, verified: true, verifyCount: 1, status: 'pending' })

    expect((await as(outsider).post(`/issues/${issue.id}/support`)).status).toBe(409)
    expect((await as(cse.faculty).post(`/issues/${issue.id}/verify`)).status).toBe(409)
    expect((await as(cse.student).post(`/issues/${issue.id}/support`)).status).toBe(403)
    expect((await as(cse.faculty).post(`/issues/${issue.id}/support`)).status).toBe(403)
    expect((await as(outsider).post(`/issues/${issue.id}/verify`)).status).toBe(403)
    expect((await Issue.findById(issue.id)).priority).toBe(6)
  })

  it('counts every person when they tap at the same moment, and nobody twice', async () => {
    const issue = await reported(cse.student, it_.place, { severity: 'low' })
    const results = await Promise.all(
      [outsider, outsider, it_.student].map((user) => as(user).post(`/issues/${issue.id}/support`)),
    )
    expect(results.map((response) => response.status).sort()).toEqual([200, 200, 409])
    const saved = await Issue.findById(issue.id)
    expect(saved.priority).toBe(2)
    expect(saved.supporters).toHaveLength(2)
    expect(saved.history).toHaveLength(3)
  })

  it('stops once the issue is resolved', async () => {
    const issue = await finished(cse.student, it_.place)
    expect((await as(outsider).post(`/issues/${issue.id}/support`)).status).toBe(409)
    expect((await as(it_.faculty).post(`/issues/${issue.id}/verify`)).status).toBe(409)
  })
})

describe('lifecycle', () => {
  it('goes from pending to resolved, reopens, and ends with a rating', async () => {
    const issue = await reported(cse.student, it_.place)
    await as(outsider).post(`/issues/${issue.id}/support`).expect(200)
    const hod = as(it_.hod)

    const early = await resolve(it_.hod, issue.id)
    expect(early.status).toBe(409)
    expect(early.body.error.message).toContain('Start work')

    const started = await hod.post(`/issues/${issue.id}/start`)
    expect(started.body.issue).toMatchObject({ status: 'in_progress', can: { start: false, resolve: true } })
    expect((await hod.post(`/issues/${issue.id}/start`)).status).toBe(409)
    expect((await mailTo(cse.student)).at(-1).subject).toContain('Work started')
    expect((await textsFor(outsider))[0]).toContain('Work has started')

    const incomplete = await hod.post(`/issues/${issue.id}/resolve`).field('remark', ' ')
    expect(incomplete.status).toBe(400)
    expect(Object.keys(incomplete.body.error.fields).sort()).toEqual(['photo', 'remark'])

    const resolved = await resolve(it_.hod, issue.id)
    expect(resolved.body.issue).toMatchObject({
      status: 'resolved',
      remark: 'Replaced the washer',
      resolvedBy: { name: it_.hod.name, role: 'hod' },
    })
    expect(resolved.body.issue.afterPhotos).toHaveLength(1)
    expect(resolved.body.issue.resolutionHours).toBe(0)
    const done = 'Your issue is fixed. Please check it and rate the work.'
    expect((await textsFor(cse.student)).at(-1)).toBe(done)
    expect((await textsFor(outsider)).at(-1)).toBe(done)
    expect((await mailTo(cse.student)).at(-1).subject).toContain('Fixed')
    expect(await mailTo(outsider)).toHaveLength(0)

    expect((await as(outsider).post(`/issues/${issue.id}/confirm`).send({ stars: 1 })).status).toBe(403)
    expect((await as(outsider).post(`/issues/${issue.id}/reopen`).field('reason', 'No')).status).toBe(403)
    const reporter = as(cse.student)
    expect((await reporter.get(`/issues/${issue.id}`)).body.issue.can).toMatchObject({ confirm: true, reopen: true })
    expect((await reporter.post(`/issues/${issue.id}/reopen`).field('reason', '')).status).toBe(400)

    const reopened = await reporter.post(`/issues/${issue.id}/reopen`).field('reason', 'Still dripping').attach('photo', photo, 'again.jpg')
    expect(reopened.body.issue).toMatchObject({ status: 'in_progress', reopenCount: 1, resolvedAt: null, resolvedBy: null })
    expect(reopened.body.issue.history.at(-1)).toMatchObject({ action: 'reopened', note: 'Still dripping', who: 'You' })
    expect(reopened.body.issue.history.at(-1).photo).toMatch(/^\/uploads\//)
    const reopenMail = (await mailTo(it_.hod)).at(-1)
    expect(reopenMail.subject).toContain('Still broken')
    expect(reopenMail.html).toContain('Still dripping')
    expect((await textsFor(it_.hod)).at(-1)).toContain('still broken')
    expect((await reporter.post(`/issues/${issue.id}/confirm`).send({ stars: 4 })).status).toBe(409)

    await resolve(it_.hod, issue.id, 'Replaced the whole tap').expect(200)
    for (const stars of [0, 6, 2.5, 'many', null, true]) {
      expect((await reporter.post(`/issues/${issue.id}/confirm`).send({ stars })).status).toBe(400)
    }
    const rated = await reporter.post(`/issues/${issue.id}/confirm`).send({ stars: 4, comment: 'Good work' })
    expect(rated.body.issue).toMatchObject({
      status: 'resolved',
      remark: 'Replaced the whole tap',
      rating: { stars: 4, comment: 'Good work' },
      can: { confirm: false, reopen: false },
    })
    expect(rated.body.issue.afterPhotos).toHaveLength(2)
    expect(rated.body.issue.history.map((entry) => entry.action)).toEqual([
      'reported', 'supported', 'started', 'resolved', 'reopened', 'resolved', 'confirmed',
    ])
    expect((await reporter.post(`/issues/${issue.id}/confirm`).send({ stars: 1 })).status).toBe(409)
    expect((await reporter.post(`/issues/${issue.id}/reopen`).field('reason', 'Again')).status).toBe(409)
  })

  it('applies a double click only once', async () => {
    const issue = await reported(cse.student, it_.place)
    const starts = await Promise.all([1, 2, 3].map(() => as(it_.hod).post(`/issues/${issue.id}/start`)))
    expect(starts.map((response) => response.status).sort()).toEqual([200, 409, 409])
    const fixes = await Promise.all([1, 2].map(() => resolve(it_.hod, issue.id)))
    expect(fixes.map((response) => response.status).sort()).toEqual([200, 409])
    expect((await Issue.findById(issue.id)).afterPhotos).toHaveLength(1)
    expect(await mailTo(cse.student)).toHaveLength(2)
  })

  it('changes the category while open and records both names', async () => {
    const issue = await reported(cse.student, it_.place)
    const changed = await as(it_.hod).patch(`/issues/${issue.id}`).send({ category: 'waste' })
    expect(changed.body.issue.category).toBe('waste')
    expect(changed.body.issue.history.at(-1)).toMatchObject({
      action: 'category_changed',
      note: 'Changed from Water leakage to Waste management',
      who: 'You',
    })
    // Staff act by name, so the reporter sees which HOD made the change.
    const seen = await as(cse.student).get(`/issues/${issue.id}`)
    expect(seen.body.issue.history.at(-1).who).toBe(it_.hod.name)
    expect((await as(it_.hod).patch(`/issues/${issue.id}`).send({ category: 'noise' })).status).toBe(400)
    const remark = await as(it_.hod).post(`/issues/${issue.id}/remarks`).send({ note: 'Plumber booked' })
    expect(remark.body.issue.history.at(-1)).toMatchObject({ action: 'remark', note: 'Plumber booked' })

    const done = await finished(cse.student, it_.place)
    expect((await as(it_.hod).patch(`/issues/${done.id}`).send({ category: 'waste' })).status).toBe(409)
  })

  it('hides duplicates and spam from everyone and tells the reporter why', async () => {
    const issue = await reported(cse.student, it_.place)
    expect((await as(it_.hod).post(`/issues/${issue.id}/hide`).send({ kind: 'boring', reason: '' })).status).toBe(400)
    const hidden = await as(it_.hod).post(`/issues/${issue.id}/hide`).send({ kind: 'duplicate', reason: 'Same as GC-0009' })
    expect(hidden.body).toEqual({ ok: true })
    for (const user of [cse.student, it_.hod, admin]) {
      expect((await as(user).get(`/issues/${issue.id}`)).status).toBe(404)
      expect((await as(user).get('/issues')).body.total).toBe(0)
    }
    expect((await as(cse.student).get('/issues/mine')).body.counts.total).toBe(0)
    expect((await textsFor(cse.student)).at(-1)).toContain('Same as GC-0009')
    expect((await AuditLog.findOne()).target).toContain('GC-0001')
    const saved = await Issue.findById(issue.id)
    expect(saved.hidden).toMatchObject({ kind: 'duplicate', reason: 'Same as GC-0009' })
    expect(saved.history.at(-1).action).toBe('hidden')

    const done = await finished(cse.student, it_.place)
    expect((await as(it_.hod).post(`/issues/${done.id}/hide`).send({ kind: 'spam', reason: 'No' })).status).toBe(409)
    expect((await as(it_.hod).get(`/issues/${done.id}`)).body.issue.can.hide).toBe(false)
    // Abuse that slipped through can still be taken down by the campus admin.
    expect((await as(admin).get(`/issues/${done.id}`)).body.issue.can.hide).toBe(true)
    expect((await as(admin).post(`/issues/${done.id}/hide`).send({ kind: 'spam', reason: 'Abusive photo' })).status).toBe(200)
    expect((await as(cse.student).get(`/issues/${done.id}`)).status).toBe(404)
  })

  it('returns the last page when someone asks for a page past the end', async () => {
    for (let count = 0; count < 3; count += 1) await reported(cse.student, it_.place)
    const list = (await as(it_.hod).get('/issues?status=open&limit=2&page=9')).body
    expect(list).toMatchObject({ page: 2, pages: 2, total: 3 })
    expect(list.items).toHaveLength(1)
    const none = (await as(it_.hod).get('/issues?status=resolved&page=5')).body
    expect(none).toMatchObject({ page: 1, pages: 1, total: 0, items: [] })
  })

  it('lets only the campus admin move an issue, and tells the new HOD', async () => {
    const issue = await reported(cse.student, it_.place)
    const to = { location: String(cse.place._id), note: 'Wrong building' }
    expect((await as(it_.hod).post(`/issues/${issue.id}/move`).send(to)).status).toBe(403)
    expect((await as(admin).post(`/issues/${issue.id}/move`).send({ location: String(it_.place._id) })).status).toBe(400)
    const moved = await as(admin).post(`/issues/${issue.id}/move`).send(to)
    expect(moved.body.issue).toMatchObject({ department: { code: 'CSE' }, location: { block: 'CSE Block' } })
    expect(moved.body.issue.history.at(-1).note).toMatch(/^From IT department.* to CSE department.*Wrong building$/)
    expect((await as(it_.hod).get(`/issues/${issue.id}`)).status).toBe(404)
    expect((await as(cse.hod).get(`/issues/${issue.id}`)).status).toBe(200)
    expect(await mailTo(cse.hod)).toHaveLength(1)
    expect(await textsFor(cse.hod)).toHaveLength(1)
    expect((await AuditLog.findOne()).action).toBe('Issue moved')
  })
})

describe('lists', () => {
  it('filters, searches, sorts and pages', async () => {
    const a = await reported(cse.student, it_.place, { severity: 'low', description: 'Tap (leaking) 50% of the day', exactSpot: 'Corner' })
    const b = await reported(outsider, cse.place, { category: 'waste', severity: 'high', description: 'Bin overflowing' })
    const c = await finished(it_.student, it_.place, { category: 'electricity', description: 'Lights left on' })
    await as(it_.faculty).post(`/issues/${a.id}/verify`).expect(200)
    await Issue.updateOne({ _id: b.id }, { $set: { dueAt: new Date(Date.now() - 1000), createdAt: new Date('2026-01-10T20:00:00Z') } }, { timestamps: false, overwriteImmutable: true })

    const codes = async (query, user = cse.student) => {
      const response = await as(user).get(`/issues?${query}`)
      expect(response.status, query).toBe(200)
      return response.body.items.map((issue) => issue.code)
    }
    const only = async (query, ...issues) =>
      expect((await codes(query)).sort(), query).toEqual(issues.map((issue) => issue.code).sort())

    await only('category=water', a)
    await only('category=water,waste', a, b)
    await only('category=water&category=waste', a, b)
    await only('status=resolved', c)
    await only('status=open', a, b)
    await only('severity=high', b)
    await only(`department=${it_.department._id}`, a, c)
    await only(`location=${cse.place._id}`, b)
    await only('block=IT%20Block', a, c)
    await only('block=Nowhere')
    await only(`location=${it_.place._id}&category=water&status=pending`, a)
    await only('overdue=1', b)
    await only('verified=1', a)
    await only(`q=${encodeURIComponent('(leaking) 50%')}`, a)
    await only('q=.*')
    await only(`q=${encodeURIComponent('bin cse block')}`, b)
    await only(`q=${a.code.toLowerCase()}`, a)
    await only('q=corner', a)
    // 20:00 UTC on 10 January is already 11 January on campus.
    await only('from=2026-01-11&to=2026-01-11', b)
    await only('from=2026-01-10&to=2026-01-10')

    expect(await codes('')).toEqual([c.code, a.code, b.code])
    expect(await codes('sort=oldest')).toEqual([b.code, a.code, c.code])
    expect(await codes('sort=priority')).toEqual([b.code, a.code, c.code])
    expect(await codes('', admin)).toEqual([b.code, a.code, c.code])

    const page = (await as(cse.student).get('/issues?limit=2&page=2')).body
    expect(page).toMatchObject({ page: 2, pages: 2, total: 3 })
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).not.toHaveProperty('reporter')
    expect(page.items[0]).not.toHaveProperty('history')
  })

  it('answers odd query strings without failing', async () => {
    await reported(cse.student, it_.place)
    const odd = [
      'category=nope', 'status=done', 'severity[$ne]=low', 'department=abc', 'location[$gt]=', 'from=2026-02-31', 'to=yesterday',
      'page=-3&limit=9999', 'page=1e308', 'page=abc&limit=0', 'sort=constructor', 'sort[]=x', 'q=%00', 'q=%5B(%2B*', 'q=a&q=b', 'overdue=maybe',
      'block[$ne]=x', `q=${'x'.repeat(3000)}`,
    ]
    for (const query of odd) {
      const { status } = await as(cse.student).get(`/issues?${query}`)
      expect([200, 400], query).toContain(status)
    }
    for (const id of ['abc', '000000000000000000000000', 'GC-9999', 'GC-', '%00', '[object Object]']) {
      expect((await as(cse.student).get(`/issues/${encodeURIComponent(id)}`)).status, id).toBe(404)
    }
  })

  it('counts my reports and finds similar open issues', async () => {
    const open = await reported(cse.student, it_.place)
    await finished(cse.student, it_.place)
    await reported(outsider, it_.place, { category: 'waste' })
    const mine = (await as(cse.student).get('/issues/mine')).body
    expect(mine.counts).toEqual({ total: 2, pending: 1, in_progress: 0, resolved: 1 })
    expect(mine.items).toHaveLength(2)
    expect(mine.items.map((issue) => [issue.status, issue.needsCheck])).toEqual([['resolved', true], ['pending', false]])
    const [fixed] = mine.items
    expect((await as(outsider).get(`/issues/${fixed.id}`)).body.issue.needsCheck).toBe(false)
    const rated = await as(cse.student).post(`/issues/${fixed.id}/confirm`).send({ stars: 5 })
    expect(rated.body.issue).toMatchObject({ needsCheck: false, can: { confirm: false, reopen: false } })

    const similar = await as(outsider).get(`/issues/similar?location=${it_.place._id}&category=water`)
    expect(similar.body.items.map((issue) => issue.code)).toEqual([open.code])
    expect(similar.body.items[0].can.support).toBe(true)
    expect((await as(outsider).get('/issues/similar')).status).toBe(400)
  })

  it('exports the filtered list as safe CSV', async () => {
    await reported(cse.student, it_.place, { description: '=HYPERLINK("http://bad","x"), two\nlines' })
    await reported(cse.student, cse.place, { category: 'waste' })
    const response = await as(it_.hod).get('/issues/export.csv')
    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toContain('text/csv')
    expect(response.text.charCodeAt(0)).toBe(0xfeff)
    expect(response.text).toContain(`"'=HYPERLINK(""http://bad"",""x""), two`)
    expect(response.text).toContain(cse.student.name)
    expect(response.text).not.toContain('GC-0002')
    const all = await as(admin).get('/issues/export.csv?category=waste')
    expect(all.text.trim().split('\r\n')).toHaveLength(2)
    expect(['+1', '-1', '@x', '\tx', '\rx', 'ok', 5, null].map(csvCell)).toEqual(["'+1", "'-1", "'@x", "'\tx", `"'\rx"`, 'ok', '5', ''])
  })

  it('lists active places in a natural order with common areas last', async () => {
    await makeLocation(cse.department, { name: 'Lab 10' })
    const { departments } = (await as(cse.student).get('/locations')).body
    expect(departments.at(-1)).toMatchObject({ isCommonArea: true })
    const cseEntry = departments.find((department) => department.code === 'CSE')
    expect(cseEntry.locations.map((location) => location.name)).toEqual(['Lab 2', 'Lab 10'])
    const names = departments.flatMap((department) => department.locations.map((location) => location.name))
    expect(names).not.toContain('Closed room')
  })

  it('uses campus time for dates', () => {
    expect(campusDayStart('from', '2026-01-11').toISOString()).toBe('2026-01-10T18:30:00.000Z')
    expect(campusDayStart('to', '2026-01-31', 1).toISOString()).toBe('2026-01-31T18:30:00.000Z')
  })
})

describe('overdue check', () => {
  it('escalates each overdue issue once, even when two checks run together', async () => {
    const late = await reported(cse.student, it_.place)
    const shared = await reported(cse.student, common.place)
    const done = await finished(cse.student, it_.place)
    await Promise.all([Notification.deleteMany({}), EmailOutbox.deleteMany({})])
    expect(await runEscalations()).toBe(0)

    const later = new Date(Date.now() + 8 * 24 * 3600_000)
    const counts = await Promise.all([runEscalations(later), runEscalations(later)])
    expect(counts[0] + counts[1]).toBe(2)
    expect(await runEscalations(later)).toBe(0)

    expect(await mailTo(it_.hod)).toHaveLength(1)
    expect(await mailTo(admin)).toHaveLength(2)
    expect(await textsFor(it_.hod)).toHaveLength(1)
    expect(await textsFor(admin)).toHaveLength(2)
    const saved = await Issue.findById(late.id)
    expect(saved.escalatedAt).toEqual(later)
    expect(saved.history.at(-1)).toMatchObject({ action: 'escalated', note: 'Not resolved within 3 days' })
    expect((await Issue.findById(done.id)).escalatedAt).toBeUndefined()
    expect((await Issue.findById(shared.id)).escalatedAt).toEqual(later)
    const seen = await as(cse.student).get(`/issues/${late.id}`)
    expect(seen.body.issue.history.at(-1).who).toBe('GreenCampus')
  })

  it('gives a reopened issue a new deadline but never escalates it twice', async () => {
    const issue = await reported(cse.student, it_.place, { severity: 'high' })
    await runEscalations(new Date(Date.now() + 25 * 3600_000))
    await as(it_.hod).post(`/issues/${issue.id}/start`).expect(200)
    await resolve(it_.hod, issue.id).expect(200)
    await Issue.updateOne({ _id: issue.id }, { $set: { dueAt: new Date(0) } })
    const reopened = await as(cse.student).post(`/issues/${issue.id}/reopen`).field('reason', 'Again')
    expect(new Date(reopened.body.issue.dueAt).getTime()).toBeGreaterThan(Date.now())
    expect(await runEscalations(new Date(Date.now() + 90 * 24 * 3600_000))).toBe(0)
  })

  it('reads the time limits when the report is sent', async () => {
    const before = config.overdueMinutes.high
    config.overdueMinutes.high = 1
    try {
      const issue = await reported(cse.student, it_.place, { severity: 'high' })
      expect(new Date(issue.dueAt) - new Date(issue.createdAt)).toBeLessThan(61_000)
    } finally {
      config.overdueMinutes.high = before
    }
  })
})

describe('notifications', () => {
  it('shows and clears only my own', async () => {
    const issue = await reported(cse.student, it_.place)
    await reported(cse.student, it_.place)
    const hod = as(it_.hod)
    const first = (await hod.get('/notifications')).body
    expect(first.unread).toBe(2)
    expect(first.pendingApprovals).toBe(0)
    expect(first.items[1]).toMatchObject({ link: `/issues/${issue.id}`, issueId: issue.id, readAt: null })

    await as(cse.student).post('/notifications/read').send({ ids: [first.items[0].id] }).expect(200)
    expect((await hod.get('/notifications')).body.unread).toBe(2)
    expect((await hod.post('/notifications/read').send({ ids: [first.items[0].id] })).body.unread).toBe(1)
    expect((await hod.post('/notifications/read')).body.unread).toBe(0)
    expect((await hod.post('/notifications/read').send({ ids: ['x'] })).status).toBe(400)
  })

  it('counts waiting sign-ups for the people who review them', async () => {
    await User.deleteMany({ accountStatus: 'pending_approval' })
    await makeUser('student', it_.department, { accountStatus: 'pending_approval' })
    await makeUser('faculty', cse.department, { accountStatus: 'pending_approval' })
    const count = async (user) => (await as(user).get('/notifications')).body.pendingApprovals
    expect(await count(it_.hod)).toBe(1)
    expect(await count(admin)).toBe(2)
    expect(await count(cse.student)).toBeNull()
  })
})
