import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../src/config.js'
import { AuditLog, Department, EmailOutbox, IdDocument, Notification, User } from '../src/models/index.js'
import { loginAs, makeDepartment, makeUser, PASSWORD, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app
let cse
let it_
let common
let cseHod
let itHod
let admin
let image
let serial = 0

beforeAll(async () => {
  app = await startTestApp()
  image = await sampleImage('SAMPLE ID')
  cse = await makeDepartment('CSE')
  it_ = await makeDepartment('IT')
  common = await makeDepartment('COMMON', { isCommonArea: true })
  cseHod = await makeUser('hod', cse)
  itHod = await makeUser('hod', it_)
  admin = await makeUser('campus_admin')
})
afterAll(stopTestApp)

const studentForm = (extra = {}) => {
  serial += 1
  return {
    name: 'Sample Student',
    email: `new.student${serial}@example.com`,
    mobile: String(8000000000 + serial),
    rollNo: `23cs${1000 + serial}`,
    department: String(cse._id),
    password: 'river-stone-9',
    ...extra,
  }
}

function signUp(agent, role, form, files = { idCard: image }) {
  const call = agent.post(`/api/auth/signup/${role}`)
  for (const [key, value] of Object.entries(form)) if (value !== undefined) call.field(key, value)
  for (const [key, buffer] of Object.entries(files)) call.attach(key, buffer, { filename: `${key}.jpg`, contentType: 'image/jpeg' })
  return call
}

async function newStudent(extra) {
  const agent = request.agent(app)
  const form = studentForm(extra)
  const response = await signUp(agent, 'student', form)
  expect(response.status).toBe(201)
  return { agent, form, user: response.body.user }
}

describe('sign-up', () => {
  it('creates a waiting student, signs them in and tells only their HOD', async () => {
    const { agent, user } = await newStudent({ role: 'campus_admin', accountStatus: 'active', rollNo: ' 23cs777 ' })
    expect(user).toMatchObject({ role: 'student', accountStatus: 'pending_approval', rollNo: '23CS777' })
    expect(user.department.code).toBe('CSE')
    expect(user).not.toHaveProperty('passwordHash')

    const me = await agent.get('/api/auth/me')
    expect(me.body.user.id).toBe(user.id)
    const blocked = await agent.get('/api/locations')
    expect([403, 404]).toContain(blocked.status)

    expect(await IdDocument.countDocuments({ user: user.id })).toBe(1)
    const notes = await Notification.find({ text: /23CS777|Sample Student/ }).lean()
    expect(notes.some((note) => String(note.user) === String(cseHod._id))).toBe(true)
    expect(notes.some((note) => String(note.user) === String(itHod._id))).toBe(false)
    expect(await EmailOutbox.countDocuments({ to: cseHod.email })).toBe(0)
  })

  it('lists every mistake at once, including a missing ID card', async () => {
    const response = await signUp(request(app), 'student', { name: '', email: 'nope', mobile: '123', password: 'short' }, {})
    expect(response.status).toBe(400)
    expect(Object.keys(response.body.error.fields).sort()).toEqual(
      ['department', 'email', 'idCard', 'mobile', 'name', 'password', 'rollNo'].sort(),
    )
  })

  it('refuses common areas and unknown departments', async () => {
    for (const department of [String(common._id), '0123456789abcdef01234567']) {
      const response = await signUp(request(app), 'student', studentForm({ department }))
      expect(response.status).toBe(400)
      expect(response.body.error.fields.department).toBeTruthy()
    }
  })

  it('names each detail that is already taken, across both kinds of email', async () => {
    const { form } = await newStudent({ collegeEmail: 'first@college.example.com' })
    const same = await signUp(request(app), 'student', { ...studentForm(), email: 'First@college.example.com', mobile: form.mobile, rollNo: form.rollNo })
    expect(same.status).toBe(409)
    expect(Object.keys(same.body.error.fields).sort()).toEqual(['email', 'mobile', 'rollNo'])

    const swapped = await signUp(request(app), 'student', studentForm({ collegeEmail: form.email }))
    expect(swapped.status).toBe(409)
    expect(swapped.body.error.fields.collegeEmail).toBeTruthy()
  })

  it('leaves no account behind when a photo cannot be read', async () => {
    const form = studentForm()
    const response = await signUp(request(app), 'student', form, { idCard: Buffer.from('not an image') })
    expect(response.status).toBe(400)
    expect(response.body.error.fields.idCard).toBeTruthy()
    expect(await User.exists({ email: form.email })).toBeNull()
  })

  it('leaves no account behind when the ID card cannot be stored', async () => {
    const form = studentForm()
    const spy = vi.spyOn(IdDocument, 'findOneAndUpdate').mockImplementationOnce(() => Promise.reject(new Error('disk full')))
    const response = await signUp(request(app), 'student', form)
    spy.mockRestore()
    expect(response.status).toBe(500)
    expect(await User.exists({ email: form.email })).toBeNull()
  })

  it('needs a profile photo and registration number for faculty', async () => {
    const { rollNo, ...form } = studentForm()
    const missing = await signUp(request(app), 'faculty', form)
    expect(missing.status).toBe(400)
    expect(Object.keys(missing.body.error.fields).sort()).toEqual(['photo', 'regNo'])

    const done = await signUp(request(app), 'faculty', { ...form, regNo: 'fac-9' }, { idCard: image, photo: image })
    expect(done.status).toBe(201)
    expect(done.body.user).toMatchObject({ role: 'faculty', regNo: 'FAC-9', accountStatus: 'pending_approval' })
    expect(done.body.user.photo).toMatch(/^\/uploads\/.+\.jpg$/)
  })

  it('tells the campus admin when the department has no HOD', async () => {
    const eee = await makeDepartment('EEE')
    await newStudent({ department: String(eee._id), name: 'Sample Eee Person' })
    const note = await Notification.findOne({ user: admin._id, text: /Sample Eee Person/ })
    expect(note.link).toBe('/manage/approvals')
  })
})

describe('login', () => {
  it('accepts the email or the college email and answers wrong details the same way', async () => {
    const { form } = await newStudent({ collegeEmail: 'second@college.example.com' })
    for (const email of [form.email.toUpperCase(), 'second@college.example.com']) {
      const response = await request(app).post('/api/auth/login').send({ email, password: form.password })
      expect(response.status).toBe(200)
      expect(response.headers['set-cookie'][0]).toMatch(/gc_session=.+HttpOnly; SameSite=Lax/)
      expect(response.headers['set-cookie'][0]).not.toMatch(/Secure/)
    }
    const wrong = await request(app).post('/api/auth/login').send({ email: form.email, password: 'wrong-pass-1' })
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'wrong-pass-1' })
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(unknown.body).toEqual(wrong.body)
  })

  it('refuses deactivated accounts and HODs who have not set a password', async () => {
    const gone = await makeUser('student', cse, { accountStatus: 'deactivated' })
    const refused = await request(app).post('/api/auth/login').send({ email: gone.email, password: PASSWORD })
    expect(refused.status).toBe(403)

    const ece = await makeDepartment('ECE')
    const fresh = await makeUser('hod', ece, { passwordHash: undefined })
    const noPassword = await request(app).post('/api/auth/login').send({ email: fresh.email, password: PASSWORD })
    expect(noPassword.status).toBe(401)
  })

  it('ends the session on logout and says nobody is signed in', async () => {
    const { agent } = await newStudent()
    await agent.post('/api/auth/logout')
    const me = await agent.get('/api/auth/me')
    expect(me.status).toBe(200)
    expect(me.body.user).toBeNull()
  })
})

describe('campus admin login', () => {
  const tryLogin = (password) => request(app).post('/api/auth/login').send({ email: admin.email, password })
  const unlock = () => User.updateOne({ _id: admin._id }, { $set: { failedLogins: 0 }, $unset: { lockedUntil: 1, loginCode: 1 } })
  beforeEach(unlock)
  afterEach(async () => {
    config.admin.twoFactor = false
    vi.restoreAllMocks()
    await unlock()
  })

  it('locks for 15 minutes after 5 wrong tries, even for the right password', async () => {
    for (let i = 0; i < 4; i += 1) expect((await tryLogin('wrong-password')).status).toBe(401)
    expect((await tryLogin('wrong-password')).status).toBe(429)
    const locked = await tryLogin(PASSWORD)
    expect(locked.status).toBe(429)
    expect(locked.body.error.message).toMatch(/15 minutes/)

    await User.updateOne({ _id: admin._id }, { $set: { lockedUntil: new Date(Date.now() - 1000) } })
    expect((await tryLogin('wrong-password')).status).toBe(401)
    expect((await tryLogin(PASSWORD)).status).toBe(200)
    expect((await User.findById(admin._id)).failedLogins).toBe(0)
  })

  it('checks at most 5 guesses when many arrive at once', async () => {
    const answers = await Promise.all(Array.from({ length: 12 }, () => tryLogin('wrong-password')))
    expect(answers.filter((answer) => answer.status === 401).length).toBeLessThanOrEqual(4)
    expect((await tryLogin(PASSWORD)).status).toBe(429)
  })

  it('keeps the admin signed in for 8 hours', async () => {
    const response = await tryLogin(PASSWORD)
    expect(response.headers['set-cookie'][0]).toMatch(/Max-Age=28800/)
  })

  it('asks for an emailed code once, and hides it in the outbox', async () => {
    config.admin.twoFactor = true
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const first = await tryLogin(PASSWORD)
    expect(first.body).toMatchObject({ twoFactorRequired: true })
    expect(first.headers['set-cookie']).toBeUndefined()
    const code = log.mock.calls.flat().join(' ').match(/\d{6}/)[0]

    const saved = await EmailOutbox.findOne({ to: admin.email }).sort({ createdAt: -1 })
    expect(saved.sensitive).toBe(true)
    expect(saved.html + saved.subject).not.toContain(code)

    // The challenge on its own is not a session.
    const sneaky = await request(app).get('/api/auth/me').set('Cookie', `gc_session=${first.body.challenge}`)
    expect(sneaky.body.user).toBeNull()

    const { challenge } = first.body
    const verify = (value) => request(app).post('/api/auth/verify-code').send({ challenge, code: value })
    const wrong = await verify(code === '000000' ? '111111' : '000000')
    expect(wrong.status).toBe(401)
    expect(wrong.body.error.fields.code).toBeTruthy()
    const right = await verify(code)
    expect(right.status).toBe(200)
    expect(right.body.user.role).toBe('campus_admin')
    expect((await verify(code)).status).toBe(401)
  })

  it('counts wrong codes towards the lock, even across new logins', async () => {
    config.admin.twoFactor = true
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const statuses = []
    for (let i = 0; i < 5; i += 1) {
      const { challenge } = (await tryLogin(PASSWORD)).body
      await User.updateOne({ _id: admin._id }, { $set: { 'loginCode.hash': 'something-else' } })
      statuses.push((await request(app).post('/api/auth/verify-code').send({ challenge, code: '123456' })).status)
    }
    expect(statuses).toEqual([401, 401, 401, 401, 429])
    expect((await tryLogin(PASSWORD)).status).toBe(429)
  })

  it('blocks everything until the first password is changed', async () => {
    await User.updateOne({ _id: admin._id }, { $set: { mustChangePassword: true } })
    const agent = await loginAs(app, admin)
    const other = await loginAs(app, admin)
    const blocked = await agent.get('/api/admin/departments')
    expect(blocked.status).toBe(403)
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED')

    const change = (newPassword, currentPassword = PASSWORD) =>
      agent.post('/api/auth/change-password').send({ currentPassword, newPassword })
    expect((await change('nine-char')).body.error.fields.newPassword).toMatch(/10/)
    expect((await change(PASSWORD)).body.error.fields.newPassword).toBeTruthy()
    expect((await change('a-much-better-one', 'not-it')).body.error.fields.currentPassword).toBeTruthy()

    const done = await change('a-much-better-one')
    expect(done.status).toBe(200)
    expect(done.body.user.mustChangePassword).toBe(false)
    expect((await agent.get('/api/admin/departments')).status).toBe(200)
    // The other open session has ended.
    expect((await other.get('/api/auth/me')).body.user).toBeNull()

    const { passwordHash } = await User.findOne({ _id: cseHod._id }).select('+passwordHash')
    await User.updateOne({ _id: admin._id }, { $set: { passwordHash } })
  })
})

describe('approvals', () => {
  it('lets only the right HOD see and approve, then deletes the ID card', async () => {
    const { agent: student, user } = await newStudent({ name: 'Approve Me' })
    const cseAgent = await loginAs(app, cseHod)
    const itAgent = await loginAs(app, itHod)

    const list = await cseAgent.get('/api/approvals?q=Approve%20Me')
    expect(list.body.items).toHaveLength(1)
    expect(list.body.items[0]).toMatchObject({ id: user.id, hasIdCard: true, departmentHasHod: true })
    expect(list.body.pendingCount).toBeGreaterThanOrEqual(1)

    const hidden = await itAgent.get(`/api/approvals?q=Approve%20Me&department=${cse._id}`)
    expect(hidden.body.items).toHaveLength(0)
    expect((await itAgent.post(`/api/approvals/${user.id}/approve`)).status).toBe(404)
    expect((await student.post(`/api/approvals/${user.id}/approve`)).status).toBe(403)

    const approved = await cseAgent.post(`/api/approvals/${user.id}/approve`)
    expect(approved.body.user.accountStatus).toBe('active')
    expect(await IdDocument.countDocuments({ user: user.id })).toBe(0)
    const saved = await User.findById(user.id)
    expect(String(saved.approvedBy)).toBe(String(cseHod._id))
    expect(saved.approvedAt).toBeInstanceOf(Date)
    expect(await EmailOutbox.countDocuments({ to: user.email, subject: /approved/ })).toBe(1)
    expect(await AuditLog.countDocuments({ action: 'Approved account', target: /Approve Me/ })).toBe(1)
    expect(await Notification.countDocuments({ user: user.id })).toBe(1)

    const again = await cseAgent.post(`/api/approvals/${user.id}/approve`)
    expect(again.status).toBe(409)
    expect(again.body.error.message).toMatch(/already approved/)
  })

  it('sends a rejected person back with a reason and lets them apply again', async () => {
    const { agent, user, form } = await newStudent({ name: 'Blurry Card' })
    const hod = await loginAs(app, cseHod)
    expect((await hod.post(`/api/approvals/${user.id}/reject`).send({ reason: ' ' })).body.error.fields.reason).toBeTruthy()
    expect((await hod.post(`/api/approvals/${user.id}/reject`).send({ reason: 'The <b>photo</b> is blurry' })).status).toBe(200)

    const email = await EmailOutbox.findOne({ to: user.email })
    expect(email.html).toContain('The &lt;b&gt;photo&lt;/b&gt; is blurry')
    const me = await agent.get('/api/auth/me')
    expect(me.body.user).toMatchObject({ accountStatus: 'rejected', rejectReason: 'The <b>photo</b> is blurry' })

    const resend = () => {
      const call = agent.put('/api/auth/application')
      for (const [key, value] of Object.entries({ ...form, name: 'Clear Card' })) call.field(key, value)
      return call.attach('idCard', image, { filename: 'id.jpg', contentType: 'image/jpeg' })
    }
    const sent = await resend()
    expect(sent.status).toBe(200)
    expect(sent.body.user).toMatchObject({ name: 'Clear Card', accountStatus: 'pending_approval', rejectReason: null })
    expect((await resend()).status).toBe(409)
  })

  it('approves in bulk and skips people outside the department', async () => {
    const mine = [await newStudent(), await newStudent()].map((item) => item.user.id)
    const other = (await newStudent({ department: String(it_._id) })).user.id
    const hod = await loginAs(app, cseHod)
    const response = await hod.post('/api/approvals/bulk-approve').send({ ids: [...mine, mine[0], other] })
    expect(response.body).toEqual({ approved: 2, skipped: 1 })
    expect((await User.findById(other)).accountStatus).toBe('pending_approval')
    expect((await hod.post('/api/approvals/bulk-approve').send({ ids: [] })).status).toBe(400)
  })
})

describe('ID cards', () => {
  it('opens only for the owner, the reviewing HOD and the campus admin', async () => {
    const { agent: owner, user } = await newStudent()
    const path = `/api/id-documents/${user.id}`
    for (const agent of [owner, await loginAs(app, cseHod), await loginAs(app, admin)]) {
      const response = await agent.get(path)
      expect(response.status).toBe(200)
      expect(response.headers['content-type']).toBe('image/jpeg')
      expect(response.headers['cache-control']).toContain('no-store')
      expect(response.headers['x-content-type-options']).toBe('nosniff')
    }
    const strangers = [
      await loginAs(app, itHod),
      await loginAs(app, await makeUser('student', cse)),
      await loginAs(app, await makeUser('faculty', cse)),
      (await newStudent()).agent,
    ]
    for (const agent of strangers) expect((await agent.get(path)).status).toBe(403)
    expect((await request(app).get(path)).status).toBe(401)
  })

  it("keeps an HOD's own card between them and the campus admin", async () => {
    await IdDocument.create({ user: itHod._id, image })
    const path = `/api/id-documents/${itHod._id}`
    expect((await (await loginAs(app, itHod)).get(path)).status).toBe(200)
    expect((await (await loginAs(app, admin)).get(path)).status).toBe(200)
    expect((await (await loginAs(app, cseHod)).get(path)).status).toBe(403)
  })
})

it('keeps department.hod pointing at a real account', async () => {
  expect(String((await Department.findById(cse._id)).hod)).toBe(String(cseHod._id))
})
