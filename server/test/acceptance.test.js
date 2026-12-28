// The story from section 15 of the brief, told through the HTTP API.
// The database is read directly only to check the email outbox and that ID cards are really gone.
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { EmailOutbox, IdDocument, User } from '../src/models/index.js'
import { PASSWORD, loginAs, makeDepartment, makeLocation, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app
let photo
const departments = {}
const places = {}
const people = {}
const as = {}
const shared = {}

const attachment = (name) => ({ filename: `${name}.jpg`, contentType: 'image/jpeg' })
const emailsTo = (address) => EmailOutbox.find({ to: address }).sort({ createdAt: 1, _id: 1 }).lean()
const idsIn = (response) => response.body.items.map((item) => item.id)

// Shows the server's own message when a step fails, which is far quicker to act on than a bare number.
function expectStatus(response, status) {
  expect(response.status, `${response.request?.method} ${response.request?.url} said ${JSON.stringify(response.body)}`).toBe(status)
}

beforeAll(async () => {
  app = await startTestApp()
  photo = await sampleImage()

  for (const code of ['CSE', 'IT', 'ECE']) {
    departments[code] = await makeDepartment(code)
    places[code] = await makeLocation(departments[code])
  }
  people.admin = await makeUser('campus_admin')
  people.cseHod = await makeUser('hod', departments.CSE)
  people.itHod = await makeUser('hod', departments.IT)
  people.faculty = await makeUser('faculty', departments.IT)
  people.otherStudent = await makeUser('student', departments.ECE)

  for (const key of Object.keys(people)) as[key] = await loginAs(app, people[key])
})
afterAll(stopTestApp)

describe('1. A new student signs up, is approved and reports a leak', () => {
  it('signs up with an ID card and waits for approval', async () => {
    as.student = request.agent(app)
    const response = await as.student
      .post('/api/auth/signup/student')
      .field('name', 'Asha Sample')
      .field('email', 'asha@example.com')
      .field('mobile', '9111111111')
      .field('rollNo', '24sample0501')
      .field('department', String(departments.CSE._id))
      .field('password', PASSWORD)
      .attach('idCard', photo, attachment('id-card'))
    expectStatus(response, 201)
    expect(response.body.user).toMatchObject({ role: 'student', accountStatus: 'pending_approval', rollNo: '24SAMPLE0501' })
    shared.studentId = response.body.user.id
    expect(await IdDocument.countDocuments({ user: shared.studentId })).toBe(1)

    const me = await as.student.get('/api/auth/me')
    expect(me.body.user.accountStatus).toBe('pending_approval')
  })

  it('cannot report while waiting', async () => {
    const response = await reportLeak(as.student)
    expectStatus(response, 403)
    expect(response.body.error.code).toBe('NOT_APPROVED')
  })

  it('is seen and approved by the CSE HOD, and by nobody else', async () => {
    const queue = await as.cseHod.get('/api/approvals')
    expectStatus(queue, 200)
    expect(idsIn(queue)).toContain(shared.studentId)
    expect(queue.body.pendingCount).toBe(1)
    const card = await as.cseHod.get(`/api/id-documents/${shared.studentId}`)
    expectStatus(card, 200)
    expect(card.headers['content-type']).toMatch(/^image\/jpeg/)

    expect(idsIn(await as.itHod.get('/api/approvals'))).not.toContain(shared.studentId)
    expectStatus(await as.itHod.get(`/api/id-documents/${shared.studentId}`), 403)
    const wrongHod = await as.itHod.post(`/api/approvals/${shared.studentId}/approve`)
    expect([403, 404]).toContain(wrongHod.status)
    expectStatus(await as.student.post(`/api/approvals/${shared.studentId}/approve`), 403)
    expect((await User.findById(shared.studentId)).accountStatus).toBe('pending_approval')

    const approved = await as.cseHod.post(`/api/approvals/${shared.studentId}/approve`)
    expectStatus(approved, 200)
    expect(approved.body.user.accountStatus).toBe('active')
  })

  it('deletes the ID card, keeps who approved it, and emails the student', async () => {
    expect(await IdDocument.countDocuments({ user: shared.studentId })).toBe(0)
    const student = await User.findById(shared.studentId)
    expect(String(student.approvedBy)).toBe(String(people.cseHod._id))
    expect(student.approvedAt).toBeInstanceOf(Date)
    expect(await emailsTo('asha@example.com')).toHaveLength(1)
  })

  it('reports a water leak in the IT block with a photo', async () => {
    const withoutPhoto = await reportLeak(as.student, { photos: 0 })
    expectStatus(withoutPhoto, 400)
    expect(withoutPhoto.body.error.fields).toHaveProperty('photos')

    const response = await reportLeak(as.student)
    expectStatus(response, 201)
    const { issue } = response.body
    expect(response.body.notified).toBe('HOD')
    expect(issue).toMatchObject({
      code: 'GC-0001', status: 'pending', category: 'water', severity: 'medium', priority: 2, isMine: true, verified: false,
    })
    // It belongs to the department where the problem is, not to the student's department.
    expect(issue.department.code).toBe('IT')
    expect(issue.beforePhotos).toHaveLength(1)
    shared.issueId = issue.id
    expectStatus(await as.student.get(issue.beforePhotos[0]), 200)
    expectStatus(await request(app).get(issue.beforePhotos[0]), 401)
  })
})

describe('2. Only the IT HOD hears about it and can act on it', () => {
  it('emails the IT HOD everything they need', async () => {
    const [email] = await emailsTo(people.itHod.email)
    expect(email).toBeTruthy()
    for (const expected of ['IT Block', 'Water leakage', 'Medium', `/issues/${shared.issueId}`]) expect(email.html).toContain(expected)
    // Text typed by people is escaped before it goes into an email.
    expect(email.html).not.toContain('<b>fast</b>')
    expect(email.attachments).toHaveLength(1)
    expect(await emailsTo(people.cseHod.email)).toHaveLength(0)
  })

  it('shows it in the IT queue', async () => {
    const queue = await as.itHod.get('/api/issues')
    expectStatus(queue, 200)
    expect(idsIn(queue)).toEqual([shared.issueId])
    const detail = await as.itHod.get(`/api/issues/${shared.issueId}`)
// The reporter is a CSE student, so the IT HOD sees the name but not the private numbers.
    expect(detail.body.issue.reporter).toMatchObject({ name: 'Asha Sample', mobile: null, rollNo: null })
    expect(detail.body.issue.can).toMatchObject({ start: true, resolve: false })
  })

  it('keeps the CSE HOD out', async () => {
    expect(idsIn(await as.cseHod.get('/api/issues'))).toEqual([])
    const address = `/api/issues/${shared.issueId}`
    expectStatus(await as.cseHod.get(address), 404)
    const attempts = [
      await as.cseHod.post(`${address}/start`),
      await as.cseHod.patch(address).send({ category: 'waste' }),
      await as.cseHod.post(`${address}/hide`).send({ kind: 'spam', reason: 'Not mine to hide' }),
    ]
    for (const attempt of attempts) expect([403, 404]).toContain(attempt.status)
    const after = await as.itHod.get(address)
    expect(after.body.issue).toMatchObject({ status: 'pending', category: 'water' })
  })

  it('refuses a student who calls an HOD action', async () => {
    expectStatus(await as.student.post(`/api/issues/${shared.issueId}/start`), 403)
  })
})

describe('3. Verification and support raise the priority', () => {
  it('adds 3 for a faculty member and 1 for a student, once each', async () => {
    const address = `/api/issues/${shared.issueId}`
    const verified = await as.faculty.post(`${address}/verify`)
    expectStatus(verified, 200)
    expect(verified.body.issue).toMatchObject({ priority: 5, verified: true, verifyCount: 1 })

    const supported = await as.otherStudent.post(`${address}/support`)
    expectStatus(supported, 200)
    expect(supported.body.issue).toMatchObject({ priority: 6, supportCount: 1, supportedByMe: true })
    // Other students never see who reported it.
    expect(supported.body.issue.reporter).toBeNull()
    expect(JSON.stringify(supported.body)).not.toContain('Asha Sample')

    const repeats = [
      await as.otherStudent.post(`${address}/support`),
      await as.faculty.post(`${address}/verify`),
      await as.student.post(`${address}/support`),
    ]
    for (const repeat of repeats) expect([403, 409]).toContain(repeat.status)
    const detail = await as.itHod.get(address)
    expect(detail.body.issue).toMatchObject({ priority: 6, supportCount: 1, verifyCount: 1 })
  })
})

describe('4. The IT HOD starts work and resolves it', () => {
  it('needs work to start first, then a photo and a remark', async () => {
    const address = `/api/issues/${shared.issueId}`
    expectStatus(await resolve(as.itHod, 'Too early'), 409)

    const started = await as.itHod.post(`${address}/start`)
    expectStatus(started, 200)
    expect(started.body.issue.status).toBe('in_progress')
    expectStatus(await as.itHod.post(`${address}/start`), 409)

    const noPhoto = await as.itHod.post(`${address}/resolve`).field('remark', 'Tap washer replaced.')
    expectStatus(noPhoto, 400)
    expect(noPhoto.body.error.fields).toHaveProperty('photo')

    const resolved = await resolve(as.itHod, 'Tap washer replaced.')
    expectStatus(resolved, 200)
    expect(resolved.body.issue).toMatchObject({ status: 'resolved', remark: 'Tap washer replaced.' })
    expect(resolved.body.issue.afterPhotos).toHaveLength(1)
    expect(resolved.body.issue.resolvedAt).toBeTruthy()
  })
})

describe('5. The student says it is still broken, then rates the second fix', () => {
  it('emails and notifies the student', async () => {
    const emails = await emailsTo('asha@example.com')
    // Approved, work started, resolved.
    expect(emails).toHaveLength(3)
    expect(emails.at(-1).html).toContain('Please check it and rate the work')
    const bell = await as.student.get('/api/notifications')
    expect(bell.body.items[0].text).toMatch(/fixed/i)
    // The supporter hears in the app, not by email.
    expect((await as.otherStudent.get('/api/notifications')).body.items[0].text).toMatch(/fixed/i)
    expect(await emailsTo(people.otherStudent.email)).toHaveLength(0)
  })

  it('reopens with a reason and tells the HOD', async () => {
    const address = `/api/issues/${shared.issueId}/reopen`
    expectStatus(await as.otherStudent.post(address).field('reason', 'Not my report'), 403)
    expectStatus(await as.student.post(address), 400)

    const before = (await emailsTo(people.itHod.email)).length
    const reopened = await as.student.post(address).field('reason', 'It drips again after an hour.')
    expectStatus(reopened, 200)
    expect(reopened.body.issue).toMatchObject({ status: 'in_progress', reopenCount: 1 })
    expect(await emailsTo(people.itHod.email)).toHaveLength(before + 1)

    // Credit is lost while the issue is open again.
    expect((await as.student.get('/api/leaderboard')).body.me.resolved).toBe(0)
  })

  it('is fixed again and rated 4 stars', async () => {
    expectStatus(await resolve(as.itHod, 'Whole tap replaced.'), 200)
    const address = `/api/issues/${shared.issueId}/confirm`
    expectStatus(await as.otherStudent.post(address).send({ stars: 1 }), 403)
    expectStatus(await as.student.post(address).send({ stars: 6 }), 400)

    const rated = await as.student.post(address).send({ stars: 4, comment: 'Works now.' })
    expectStatus(rated, 200)
    expect(rated.body.issue).toMatchObject({ status: 'resolved', rating: { stars: 4, comment: 'Works now.' }, remark: 'Whole tap replaced.' })
    expect(rated.body.issue.history.map((entry) => entry.action)).toEqual([
      'reported', 'verified', 'supported', 'started', 'resolved', 'reopened', 'resolved', 'confirmed',
    ])
  })
})

describe('6. Every number reflects the result', () => {
  beforeAll(async () => {
    // A second, open issue somewhere else, so the counts and filters have something to tell apart.
    const response = await as.otherStudent
      .post('/api/issues')
      .field('location', String(places.CSE._id))
      .field('category', 'waste')
      .field('severity', 'low')
      .field('description', 'Bin overflows by noon.')
      .attach('photos', photo, attachment('bin'))
    expectStatus(response, 201)
    shared.openIssueId = response.body.issue.id
  })

  it('updates the dashboard counts and category chart', async () => {
    const { body } = await as.student.get('/api/dashboard')
    expect(body.totals).toMatchObject({ total: 2, pending: 1, in_progress: 0, resolved: 1, overdue: 0 })
    expect(body.byCategory).toHaveLength(5)
    expect(body.byCategory.find((row) => row.category === 'water')).toMatchObject({ total: 1, resolved: 1, pending: 0 })
    expect(body.byCategory.find((row) => row.category === 'waste')).toMatchObject({ total: 1, resolved: 0, pending: 1 })
    expect(body.averageRating).toMatchObject({ stars: 4, count: 1 })
    expect(body.mine).toMatchObject({ total: 1, pending: 0, in_progress: 0, resolved: 1 })
    expect(body.trend).toHaveLength(30)
    expect(body.trend.at(-1)).toMatchObject({ reported: 2, resolved: 1 })

    const cse = await as.cseHod.get('/api/dashboard')
    expect(cse.body.scope).toBe('department')
    expect(cse.body.totals).toMatchObject({ total: 1, pending: 1, resolved: 0 })
  })

  it('filters by category, location and status', async () => {
    const search = async (query) => idsIn(await as.student.get('/api/issues').query(query)).sort()
    const both = [shared.issueId, shared.openIssueId].sort()
    expect(await search({})).toEqual(both)
    expect(await search({ category: 'water' })).toEqual([shared.issueId])
    expect(await search({ category: 'green' })).toEqual([])
    expect(await search({ location: String(places.IT._id) })).toEqual([shared.issueId])
    expect(await search({ location: String(places.ECE._id) })).toEqual([])
    expect(await search({ status: 'resolved' })).toEqual([shared.issueId])
    expect(await search({ status: 'pending' })).toEqual([shared.openIssueId])
    expect(await search({ category: 'water', location: String(places.IT._id), status: 'resolved' })).toEqual([shared.issueId])
    expect(await search({ category: 'water', status: 'pending' })).toEqual([])
    expect(await search({ q: 'overflows' })).toEqual([shared.openIssueId])
  })

  it('gives the student a badge and lists the report under My reports', async () => {
    const { body } = await as.student.get('/api/leaderboard')
    expect(body.me.resolved).toBe(1)
    expect(body.me.badges.find((badge) => badge.key === 'green_starter').earned).toBe(true)
    expect(body.me.badges.find((badge) => badge.key === 'eco_warrior').earned).toBe(false)
    expect(body.students[0]).toMatchObject({ rank: 1, name: 'Asha Sample', resolved: 1, isMe: true })

    const mine = await as.student.get('/api/issues/mine')
    expect(mine.body.counts).toMatchObject({ total: 1, pending: 0, in_progress: 0, resolved: 1 })
    expect(idsIn(mine)).toEqual([shared.issueId])
  })
})

describe('7. The campus admin appoints an ECE HOD', () => {
  const hod = { name: 'Ece Sample', email: 'ece.hod@example.com', mobile: '9222222222', regNo: 'SAMPLE-HOD-ECE' }

  it('creates the account and emails a one-time link', async () => {
    const create = (agent) =>
      agent
        .post(`/api/admin/departments/${departments.ECE._id}/hod`)
        .field(hod)
        .attach('photo', photo, attachment('portrait'))
        .attach('idCard', photo, attachment('id-card'))
    expectStatus(await create(as.itHod), 403)
    const created = await create(as.admin)
    expectStatus(created, 201)
    expect(created.body.department.hod).toMatchObject({ email: hod.email, role: 'hod', passwordSet: false })
    shared.hodId = created.body.department.hod.id

    const [email] = await emailsTo(hod.email)
    shared.token = email.html.match(/\/set-password\?token=([\w-]+)/)?.[1]
    expect(shared.token).toBeTruthy()
    // Only a hash is kept, so reading the database does not reveal a working link.
    expect(JSON.stringify(await User.findById(shared.hodId).select('+passwordToken').lean())).not.toContain(shared.token)
  })

  it('lets the new HOD set a password once and sign in', async () => {
    const blocked = await request(app).post('/api/auth/login').send({ email: hod.email, password: PASSWORD })
    expect(blocked.status).toBeGreaterThanOrEqual(400)

    const check = await request(app).get(`/api/auth/set-password/${shared.token}`)
    expectStatus(check, 200)
    expect(check.body.email).toBe(hod.email)
    expectStatus(await request(app).post('/api/auth/set-password').send({ token: shared.token, password: PASSWORD }), 200)

    expectStatus(await request(app).get(`/api/auth/set-password/${shared.token}`), 404)
    const reused = await request(app).post('/api/auth/set-password').send({ token: shared.token, password: 'another-pass-123' })
    expect(reused.status).toBeGreaterThanOrEqual(400)

    as.eceHod = await loginAs(app, { email: hod.email })
  })

  it('shows the new HOD only ECE', async () => {
    expect(idsIn(await as.eceHod.get('/api/issues'))).toEqual([])
    expectStatus(await as.eceHod.get(`/api/issues/${shared.issueId}`), 404)

    const report = await as.student
      .post('/api/issues')
      .field('location', String(places.ECE._id))
      .field('category', 'electricity')
      .field('severity', 'high')
      .field('description', 'Lights are on in an empty lab.')
      .attach('photos', photo, attachment('lights'))
    expectStatus(report, 201)
    expect(idsIn(await as.eceHod.get('/api/issues'))).toEqual([report.body.issue.id])
    const dashboard = await as.eceHod.get('/api/dashboard')
    expect(dashboard.body.department.code).toBe('ECE')
    expect(dashboard.body.totals.total).toBe(1)
  })

  it('has no way to make a second campus admin', async () => {
    const attempt = await request(app)
      .post('/api/auth/signup/student')
      .field({ name: 'Second Admin', email: 'second@example.com', mobile: '9333333333', rollNo: 'SAMPLE999', password: PASSWORD })
      .field('department', String(departments.CSE._id))
      .field('role', 'campus_admin')
      .field('accountStatus', 'active')
      .attach('idCard', photo, attachment('id-card'))
    if (attempt.status === 201) {
      expect(attempt.body.user).toMatchObject({ role: 'student', accountStatus: 'pending_approval' })
    } else {
      expect(attempt.status).toBe(400)
    }
    // Even code that skips the API is stopped by the database.
    await expect(
      User.create({ name: 'Second', email: 'second.admin@example.com', role: 'campus_admin', accountStatus: 'active' }),
    ).rejects.toMatchObject({ code: 11000 })
    expect(await User.countDocuments({ role: 'campus_admin' })).toBe(1)
  })

  it('lets nobody else open the ID card', async () => {
    const address = `/api/id-documents/${shared.hodId}`
    expectStatus(await as.admin.get(address), 200)
    expectStatus(await as.eceHod.get(address), 200)
    for (const key of ['itHod', 'cseHod', 'faculty', 'student', 'otherStudent']) expectStatus(await as[key].get(address), 403)
    expectStatus(await request(app).get(address), 401)
  })
})

function reportLeak(agent, { photos = 1 } = {}) {
  const call = agent
    .post('/api/issues')
    .field('location', String(places.IT._id))
    .field('exactSpot', 'Third tap from the door')
    .field('category', 'water')
    .field('severity', 'medium')
    .field('description', 'Tap keeps running <b>fast</b> even when closed.')
  for (let index = 0; index < photos; index += 1) call.attach('photos', photo, attachment(`leak-${index}`))
  return call
}

function resolve(agent, remark) {
  return agent.post(`/api/issues/${shared.issueId}/resolve`).field('remark', remark).attach('photo', photo, attachment('after'))
}
