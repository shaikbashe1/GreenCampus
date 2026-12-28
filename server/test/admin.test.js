import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../src/config.js'
import { AuditLog, Department, EmailOutbox, IdDocument, Issue, Location, User } from '../src/models/index.js'
import { flushEmails, queueEmail, setTransport } from '../src/services/email.js'
import { loginAs, makeDepartment, makeLocation, makeUser, PASSWORD, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app
let admin
let agent
let image
let serial = 0

beforeAll(async () => {
  app = await startTestApp()
  image = await sampleImage('SAMPLE ID')
  admin = await makeUser('campus_admin')
  agent = await loginAs(app, admin)
})
afterAll(stopTestApp)

let department
beforeEach(async () => {
  serial += 1
  department = await makeDepartment(`D${serial}`)
})

const hodForm = (extra = {}) => {
  serial += 1
  return { name: 'Sample Hod', email: `new.hod${serial}@example.com`, mobile: String(7000000000 + serial), regNo: `H-${serial}`, ...extra }
}
function assignHod(form, { target = department, files = { photo: image, idCard: image }, as = agent } = {}) {
  const call = as.post(`/api/admin/departments/${target._id}/hod`)
  for (const [key, value] of Object.entries(form)) call.field(key, value)
  for (const [key, buffer] of Object.entries(files)) call.attach(key, buffer, { filename: `${key}.jpg`, contentType: 'image/jpeg' })
  return call
}
const linkFor = async (email) => {
  const entry = await EmailOutbox.findOne({ to: email }).sort({ createdAt: -1 })
  return entry.html.match(/set-password\?token=([\w-]+)/)[1]
}
const makeIssue = (place, extra = {}) =>
  Issue.create({
    code: `T-${(serial += 1)}`,
    reporter: admin._id,
    department: place.department,
    location: place._id,
    category: 'water',
    severity: 'low',
    description: 'Sample issue',
    beforePhotos: ['/uploads/a.jpg'],
    dueAt: new Date(),
    ...extra,
  })

it('is closed to everyone except the campus admin', async () => {
  const others = [await makeUser('student', department), await makeUser('faculty', department), await makeUser('hod', department)]
  for (const user of others) {
    const other = await loginAs(app, user)
    for (const path of ['departments', 'locations', 'users', 'audit', 'outbox', 'qr']) {
      expect((await other.get(`/api/admin/${path}`)).status).toBe(403)
    }
    expect((await assignHod(hodForm(), { as: other })).status).toBe(403)
  }
  expect((await request(app).get('/api/admin/users')).status).toBe(401)
})

describe('HOD accounts', () => {
  it('creates an HOD who sets a password from a link that works once', async () => {
    const form = hodForm()
    const created = await assignHod(form)
    expect(created.status).toBe(201)
    expect(created.body.department.hod).toMatchObject({ email: form.email, role: 'hod', accountStatus: 'active', passwordSet: false })
    expect(await IdDocument.countDocuments({ user: created.body.department.hod.id })).toBe(1)

    const token = await linkFor(form.email)
    const stored = await User.findOne({ email: form.email }).select('+passwordToken')
    expect(stored.passwordToken.hash).not.toBe(token)
    const shown = await request(app).get(`/api/auth/set-password/${token}`)
    expect(shown.body).toMatchObject({ name: 'Sample Hod', email: form.email, department: { code: department.code } })

    const browser = request.agent(app)
    const weak = await browser.post('/api/auth/set-password').send({ token, password: 'short' })
    expect(weak.status).toBe(400)
    const both = await Promise.all([1, 2].map(() => request(app).post('/api/auth/set-password').send({ token, password: 'river-stone-9' })))
    expect(both.map((response) => response.status).sort()).toEqual([200, 404])
    expect((await request(app).get(`/api/auth/set-password/${token}`)).status).toBe(404)

    const login = await browser.post('/api/auth/login').send({ email: form.email, password: 'river-stone-9' })
    expect(login.body.user.department.code).toBe(department.code)
    expect((await browser.get('/api/approvals')).status).toBe(200)
  })

  it('refuses an expired link', async () => {
    const form = hodForm()
    await assignHod(form)
    const token = await linkFor(form.email)
    await User.updateOne({ email: form.email }, { $set: { 'passwordToken.expiresAt': new Date(Date.now() - 1000) } })
    expect((await request(app).post('/api/auth/set-password').send({ token, password: 'river-stone-9' })).status).toBe(404)
  })

  it('replaces an HOD only when asked, and never by a failed attempt', async () => {
    const old = await makeUser('hod', department)
    const oldAgent = await loginAs(app, old)
    expect((await assignHod(hodForm())).status).toBe(409)

    const failures = [
      await assignHod(hodForm({ replace: 'true', mobile: '12' })),
      await assignHod(hodForm({ replace: 'true', email: admin.email })),
      await assignHod(hodForm({ replace: 'true' }), { files: { photo: image, idCard: Buffer.from('broken') } }),
    ]
    expect(failures.map((response) => response.status)).toEqual([400, 409, 400])
    const spy = vi.spyOn(Department, 'updateOne').mockImplementationOnce(() => Promise.reject(new Error('lost connection')))
    const crashed = hodForm({ replace: 'true' })
    expect((await assignHod(crashed)).status).toBe(500)
    spy.mockRestore()
    expect(await User.exists({ email: crashed.email })).toBeNull()
    expect((await User.findById(old._id)).accountStatus).toBe('active')
    expect(String((await Department.findById(department._id)).hod)).toBe(String(old._id))

    const done = await assignHod(hodForm({ replace: 'true' }))
    expect(done.status).toBe(201)
    expect((await User.findById(old._id)).accountStatus).toBe('deactivated')
    expect((await oldAgent.get('/api/auth/me')).body.user).toBeNull()
    expect(await User.countDocuments({ role: 'hod', department: department._id, accountStatus: 'active' })).toBe(1)
    expect(await AuditLog.countDocuments({ action: 'Replaced HOD', note: new RegExp(old.name) })).toBe(1)

    const back = await agent.post(`/api/admin/users/${old._id}/reactivate`)
    expect(back.status).toBe(409)
  })

  it('ends with one HOD when two are assigned at the same moment', async () => {
    const answers = await Promise.all([assignHod(hodForm()), assignHod(hodForm())])
    expect(answers.map((answer) => answer.status)).toContain(201)
    const active = await User.find({ role: 'hod', department: department._id, accountStatus: 'active' })
    expect(active).toHaveLength(1)
    expect(String((await Department.findById(department._id)).hod)).toBe(String(active[0]._id))
  })

  it('promotes approved faculty of the department, who keep their password', async () => {
    const teacher = await makeUser('faculty', department)
    const outsider = await makeUser('faculty', await makeDepartment(`X${serial}`))
    const waiting = await makeUser('faculty', department, { accountStatus: 'pending_approval' })
    const promote = (userId) => agent.post(`/api/admin/departments/${department._id}/hod/promote`).send({ userId: String(userId) })

    const choices = await agent.get(`/api/admin/departments/${department._id}/faculty`)
    expect(choices.body.items.map((item) => item.id)).toEqual([String(teacher._id)])
    expect((await promote(outsider._id)).status).toBe(400)
    expect((await promote(waiting._id)).status).toBe(400)

    const done = await promote(teacher._id)
    expect(done.body.department.hod).toMatchObject({ id: String(teacher._id), role: 'hod', passwordSet: true })
    expect(await linkFor(teacher.email)).toBeTruthy()
    expect((await (await loginAs(app, teacher)).get('/api/approvals')).status).toBe(200)
  })

  it('removes an HOD and refuses one for common areas', async () => {
    const hod = await makeUser('hod', department)
    const removed = await agent.delete(`/api/admin/departments/${department._id}/hod`)
    expect(removed.body.department.hod).toBeNull()
    expect((await User.findById(hod._id)).accountStatus).toBe('deactivated')
    expect((await agent.delete(`/api/admin/departments/${department._id}/hod`)).status).toBe(404)

    const common = await makeDepartment(`C${serial}`, { isCommonArea: true })
    expect((await assignHod(hodForm(), { target: common })).status).toBe(409)
  })
})

describe('departments and places', () => {
  it('adds, renames and deletes only empty departments', async () => {
    const added = await agent.post('/api/admin/departments').send({ name: 'Bio Technology', code: 'bt' })
    expect(added.status).toBe(201)
    expect(added.body.department).toMatchObject({ code: 'BT', hod: null, counts: { people: 0, locations: 0, openIssues: 0 } })
    const { id } = added.body.department
    const twice = await agent.post('/api/admin/departments').send({ name: 'bio technology', code: 'BT' })
    expect(twice.status).toBe(409)
    expect(Object.keys(twice.body.error.fields).sort()).toEqual(['code', 'name'])
    expect((await agent.patch(`/api/admin/departments/${id}`).send({ name: 'Biotechnology' })).body.department.name).toBe('Biotechnology')

    const place = await makeLocation({ _id: id, code: 'BT' })
    const refused = await agent.delete(`/api/admin/departments/${id}`)
    expect(refused.status).toBe(409)
    expect(refused.body.error.message).toContain('1 place')
    await Location.deleteOne({ _id: place._id })
    expect((await agent.delete(`/api/admin/departments/${id}`)).body).toEqual({ ok: true })
  })

  it('switches off a place with past issues and deletes an unused one', async () => {
    const body = { department: String(department._id), block: 'Main', floor: '1st floor', name: 'Lab 1' }
    const first = await agent.post('/api/admin/locations').send(body)
    expect(first.body.location.label).toBe('Main, 1st floor, Lab 1')
    expect((await agent.post('/api/admin/locations').send({ ...body, name: 'lab 1' })).status).toBe(409)
    const second = await agent.post('/api/admin/locations').send({ ...body, name: 'Lab 2' })

    const used = await Location.findById(first.body.location.id)
    await makeIssue(used, { hidden: { by: admin._id, kind: 'spam', reason: 'Test' } })
    expect((await agent.delete(`/api/admin/locations/${used._id}`)).body).toEqual({ removed: 'switched_off' })
    expect((await agent.delete(`/api/admin/locations/${second.body.location.id}`)).body).toEqual({ removed: 'deleted' })

    const list = await agent.get(`/api/admin/locations?department=${department._id}`)
    expect(list.body.items).toHaveLength(1)
    expect(list.body.items[0]).toMatchObject({ active: false, issueCount: 0 })
    const on = await agent.patch(`/api/admin/locations/${used._id}`).send({ active: true })
    expect(on.body.location.active).toBe(true)
  })

  it('makes a QR code for every active place', async () => {
    const place = await makeLocation(department)
    await makeLocation(department, { name: 'Old store', active: false })
    const sheet = await agent.get(`/api/admin/qr?department=${department._id}`)
    expect(sheet.body.items).toHaveLength(1)
    expect(sheet.body.items[0].url).toBe(`${config.publicUrl}/report?loc=${place._id}`)
    expect(sheet.body.items[0].image).toMatch(/^data:image\/svg\+xml;base64,/)
  })
})

describe('users', () => {
  it('searches as plain text and pages through accounts', async () => {
    const student = await makeUser('student', department, { name: 'Dot . Person' })
    const found = await agent.get(`/api/admin/users?q=${encodeURIComponent('t . p')}&role=student`)
    expect(found.body.items.map((item) => item.id)).toEqual([String(student._id)])
    expect((await agent.get('/api/admin/users?q=.*%28')).body.total).toBe(0)
    const page = await agent.get('/api/admin/users?limit=2&page=2')
    expect(page.body.items.length).toBeLessThanOrEqual(2)
    expect(page.body.page).toBe(2)
    expect((await agent.get('/api/admin/users?role=king')).status).toBe(400)
  })

  it('deactivates and reactivates without skipping the ID check', async () => {
    const student = await makeUser('student', department)
    const studentAgent = await loginAs(app, student)
    expect((await agent.post(`/api/admin/users/${student._id}/deactivate`)).body.user.accountStatus).toBe('deactivated')
    expect((await agent.post(`/api/admin/users/${student._id}/deactivate`)).status).toBe(409)
    expect((await studentAgent.get('/api/auth/me')).body.user).toBeNull()

    // Never approved, so it goes back to waiting.
    expect((await agent.post(`/api/admin/users/${student._id}/reactivate`)).body.user.accountStatus).toBe('pending_approval')

    const hod = await makeUser('hod', department)
    await agent.post(`/api/admin/users/${hod._id}/deactivate`)
    expect((await Department.findById(department._id)).hod).toBeNull()
    expect((await agent.post(`/api/admin/users/${hod._id}/reactivate`)).body.user.accountStatus).toBe('active')
    expect(String((await Department.findById(department._id)).hod)).toBe(String(hod._id))
  })

  it('deletes a sign-up that was never approved, so its roll number can be used again', async () => {
    const fake = await makeUser('student', department, { accountStatus: 'rejected', approvedAt: null, rollNo: 'TAKEN01' })
    await IdDocument.create({ user: fake._id, image })
    const approved = await makeUser('student', department, { approvedAt: new Date() })
    await agent.post(`/api/admin/users/${approved._id}/deactivate`)
    const hod = await makeUser('hod', department)

    for (const person of [approved, hod, admin]) {
      expect((await agent.delete(`/api/admin/users/${person._id}`)).status).toBe(409)
    }
    expect((await agent.delete(`/api/admin/users/${fake._id}`)).body).toEqual({ ok: true })
    expect(await User.exists({ _id: fake._id })).toBeNull()
    expect(await IdDocument.exists({ user: fake._id })).toBeNull()
    await makeUser('student', department, { rollNo: 'TAKEN01' })
    expect((await agent.delete(`/api/admin/users/${fake._id}`)).status).toBe(404)
    expect((await agent.get('/api/admin/audit?q=Deleted account')).body.items[0].target).toContain(fake.name)
  })

  it('protects the one campus admin', async () => {
    expect((await agent.post(`/api/admin/users/${admin._id}/deactivate`)).status).toBe(409)
    expect((await agent.post(`/api/admin/users/${admin._id}/password-link`)).status).toBe(409)
    await expect(makeUser('campus_admin')).rejects.toThrow(/E11000/)
    await assignHod(hodForm({ role: 'campus_admin' }))
    expect(await User.countDocuments({ role: 'campus_admin' })).toBe(1)
  })

  it('emails a new password link that ends old sessions', async () => {
    const student = await makeUser('student', department)
    const old = await loginAs(app, student)
    expect((await agent.post(`/api/admin/users/${student._id}/password-link`)).status).toBe(200)
    const token = await linkFor(student.email)
    expect((await request(app).post('/api/auth/set-password').send({ token, password: 'fresh-start-1' })).status).toBe(200)
    expect((await old.get('/api/auth/me')).body.user).toBeNull()
    expect((await request(app).post('/api/auth/login').send({ email: student.email, password: PASSWORD })).status).toBe(401)
  })
})

describe('audit log and outbox', () => {
  it('lists the newest actions first and can be searched', async () => {
    const log = await agent.get('/api/admin/audit?q=password%20link')
    expect(log.body.items[0]).toMatchObject({ actorName: admin.name, action: 'Sent password link' })
  })

  it('shows a saved email with its photo and sends it again after a failure', async () => {
    const attachments = [{ filename: 'photo.jpg', url: '/uploads/pic.jpg', cid: 'photo' }]
    await queueEmail({ to: 'someone@example.com', subject: 'With photo', html: '<img src="cid:photo">', attachments })
    const { id } = (await agent.get('/api/admin/outbox?state=not_sent')).body.items.find((item) => item.subject === 'With photo')
    expect((await agent.get('/api/admin/outbox')).body.smtpReady).toBe(false)
    expect((await agent.get(`/api/admin/outbox/${id}`)).body.email.html).toBe('<img src="/uploads/pic.jpg">')

    config.smtp.redirectTo = 'inbox@campus.local'
    let broken = true
    const sent = []
    setTransport({
      sendMail: async (message) => {
        if (broken) throw new Error('Mail server is down')
        sent.push(message)
      },
    })
    try {
      const retry = () => agent.post(`/api/admin/outbox/${id}/retry`)
      expect((await retry()).status).toBe(200)
      await flushEmails()
      expect((await agent.get(`/api/admin/outbox/${id}`)).body.email).toMatchObject({ state: 'failed', error: 'Mail server is down' })
      broken = false
      await retry()
      await flushEmails()
      expect((await agent.get(`/api/admin/outbox/${id}`)).body.email).toMatchObject({ state: 'sent', error: null, attempts: 2 })
      expect(sent[0]).toMatchObject({ to: 'inbox@campus.local' })
      expect((await retry()).status).toBe(409)
    } finally {
      setTransport(null)
      config.smtp.redirectTo = ''
    }
  })

  it('sends an email once when Retry is clicked several times', async () => {
    await queueEmail({ to: 'person@college.ac.in', subject: 'Clicked twice', html: '<p>Hello</p>' })
    const entry = await EmailOutbox.findOne({ subject: 'Clicked twice' })
    let sent = 0
    setTransport({ sendMail: async () => (sent += 1) })
    try {
      const answers = await Promise.all([1, 2, 3].map(() => agent.post(`/api/admin/outbox/${entry._id}/retry`)))
      await flushEmails()
      expect(answers.filter(({ status }) => status === 200)).toHaveLength(1)
      expect(answers.filter(({ status }) => status === 409)).toHaveLength(2)
      expect(sent).toBe(1)
    } finally {
      setTransport(null)
    }
  })

  it('never sends a login code email again', async () => {
    await queueEmail({ to: 'admin@example.com', subject: 'Code', html: '123456', outboxHtml: 'hidden' })
    const entry = await EmailOutbox.findOne({ subject: 'Code' })
    expect((await agent.post(`/api/admin/outbox/${entry._id}/retry`)).status).toBe(409)
  })
})

describe('forgot password', () => {
  const ask = (email) => request(app).post('/api/auth/forgot-password').send({ email })
  const token = async (id) => (await User.findById(id).select('+passwordToken')).passwordToken

  it('makes one link for a real account and answers the same for anyone', async () => {
    const user = await makeUser('student', await makeDepartment('FP'), { email: 'lost@example.com' })
    const known = await ask('lost@example.com')
    const first = await token(user._id)
    expect(first.hash).toBeTruthy()

    // A second press keeps the link that is already on its way.
    await ask('lost@example.com')
    expect((await token(user._id)).hash).toBe(first.hash)

    const unknown = await ask('nobody@example.com')
    expect([known.status, known.body]).toEqual([200, { ok: true }])
    expect([unknown.status, unknown.body]).toEqual([200, { ok: true }])
  })

  it('never makes a link for the campus admin', async () => {
    const boss = await User.findById(admin._id)
    expect((await ask(boss.email)).status).toBe(200)
    expect((await token(boss._id))?.hash).toBeUndefined()
  })
})
