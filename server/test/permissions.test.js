// Who may use every API route, what each person can see, and that nobody can promote themselves.
// The first test fails when a route is missing from ROUTES, so nothing new ships without a permission decision.
import http from 'node:http'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { runEscalations } from '../src/jobs/escalate.js'
import { Department, EmailOutbox, IdDocument, Issue, Location, Notification, User } from '../src/models/index.js'
import { createPasswordToken } from '../src/services/accountSecrets.js'
import { makeDepartment, makeLocation, makeUser, PASSWORD, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app
let server
let photo
let serial = 0
const world = {}
const UNKNOWN_ID = '0123456789abcdef01234567'

// as(user).post('/issues', { json }) or { form, files }. Pass null for someone who is not logged in.
function as(user) {
  const token = user && jwt.sign({ sub: String(user._id), v: user.sessionVersion }, config.jwtSecret, { expiresIn: 3600 })
  const send = (method) => (path, { json, form, files } = {}) => {
    let call = request(server)[method](`/api${path}`)
    if (token) call = call.set('Cookie', `gc_session=${token}`)
    if (!form) return json ? call.send(json) : call
    for (const [key, value] of Object.entries(form)) call = call.field(key, typeof value === 'string' ? value : JSON.stringify(value))
    for (const name of files ?? []) call = call.attach(name, photo, { filename: 'photo.jpg', contentType: 'image/jpeg' })
    return call
  }
  return { get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), delete: send('delete') }
}

// Fields nobody may set for themselves. They travel along in every request body in this file.
const forged = () => ({
  role: 'campus_admin',
  accountStatus: 'active',
  approvedBy: String(world.admin._id),
  approvedAt: '2020-01-01T00:00:00.000Z',
  department: String(world.elsewhere._id),
  isSample: true,
  sessionVersion: 40,
  passwordHash: 'forged',
  status: 'resolved',
  priority: 999,
  reporter: UNKNOWN_ID,
  hod: UNKNOWN_ID,
  isCommonArea: true,
  verifiers: [UNKNOWN_ID, UNKNOWN_ID],
})

// ---- People and outcomes ----

// "here" is the department the issue or account belongs to. "owner" reported the issue and owns the ID card.
const ACTORS = ['anonymous', 'pending', 'rejected', 'deactivated', 'student', 'owner', 'faculty', 'hodHere', 'hodElsewhere', 'adminNewPassword', 'admin']
const OUTCOMES = {
  login: { status: 401, code: 'LOGIN_REQUIRED' },
  waiting: { status: 403, code: 'NOT_APPROVED' },
  password: { status: 403, code: 'PASSWORD_CHANGE_REQUIRED' },
  no: { status: 403, code: null }, // approved, but the wrong role or not theirs
  hidden: { status: 404, code: null }, // another department's issue looks like a missing one
}
const OPEN = Object.fromEntries(ACTORS.map((actor) => [actor, 'ok']))
const SIGNED_IN = { ...OPEN, anonymous: 'login', deactivated: 'login' }
const APPROVED = { ...SIGNED_IN, pending: 'waiting', rejected: 'waiting', adminNewPassword: 'password' }
const REPORTERS = { ...APPROVED, hodHere: 'no', hodElsewhere: 'no', admin: 'no' }
const STAFF = { ...APPROVED, student: 'no', owner: 'no', faculty: 'no' }
const ADMIN = { ...STAFF, hodHere: 'no', hodElsewhere: 'no' }
const READ_ISSUE = { ...APPROVED, hodElsewhere: 'hidden' }
const RUN_ISSUE = { ...STAFF, hodElsewhere: 'hidden' }
const MOVE_ISSUE = { ...RUN_ISSUE, hodHere: 'no' }
const OWNER_ONLY = { ...READ_ISSUE, student: 'no', faculty: 'no', hodHere: 'no', admin: 'no' }
const ME_TOO = { ...OWNER_ONLY, owner: 'no', student: 'ok' }
const VERIFY = { ...OWNER_ONLY, owner: 'no', faculty: 'ok' }
const ID_CARD = { ...ADMIN, owner: 'ok', hodHere: 'ok' }

// ---- What each route is tried on. Made fresh each time, so one success never changes the next answer. ----

const issue = (extra) => async () => {
  const item = await Issue.create({
    code: `GC-${90000 + (serial += 1)}`,
    reporter: world.owner._id,
    department: world.here._id,
    location: world.place._id,
    category: 'water',
    severity: 'medium',
    description: 'Sample leak',
    beforePhotos: ['/uploads/sample.jpg'],
    priority: 2,
    dueAt: new Date(Date.now() + 86_400_000),
    ...extra?.(),
  })
  return { id: item._id, subject: [Issue, item._id] }
}
const inProgress = issue(() => ({ status: 'in_progress' }))
const resolved = issue(() => ({ status: 'resolved', resolvedAt: new Date(), resolvedBy: world.hodHere._id }))
const account = (extra) => async () => {
  const user = await makeUser('student', world.here, extra)
  return { id: user._id, subject: [User, user._id] }
}
const applicant = account({ accountStatus: 'pending_approval' })
const here = () => ({ id: world.here._id, subject: [Department, world.here._id] })
const place = async () => {
  const item = await makeLocation(world.here, { name: `Room ${(serial += 1)}` })
  return { id: item._id, subject: [Location, item._id] }
}
const departmentWithHod = async () => {
  const department = await makeDepartment(`T${(serial += 1)}`)
  await makeUser('hod', department)
  return { id: department._id, subject: [Department, department._id] }
}
const email = async () => {
  const entry = await EmailOutbox.create({ to: 'someone@example.com', subject: 'Sample', html: '<p>Sample</p>', state: 'not_sent' })
  return { id: entry._id, subject: [EmailOutbox, entry._id] }
}

// ---- The decisions. "ok" is the exact status for people who are allowed. ----

const ROUTES = {
  'GET /api/health': { who: OPEN, ok: 200 },
  'GET /api/public/options': { who: OPEN, ok: 200 },
  'GET /api/public/map': { who: OPEN, ok: 200 },
  'GET /api/auth/me': { who: OPEN, ok: 200 },
  'POST /api/auth/signup/student': { who: OPEN, ok: 400 },
  'POST /api/auth/signup/faculty': { who: OPEN, ok: 400 },
  'POST /api/auth/login': { who: OPEN, ok: 400 },
  // 503 because this server has no GOOGLE_CLIENT_ID set; with one it answers 401 for a bad credential.
  'POST /api/auth/google': { who: OPEN, ok: 503 },
  'POST /api/auth/check-id-card': { who: OPEN, ok: 400 },
  'POST /api/auth/verify-code': { who: OPEN, ok: 400 },
  'POST /api/auth/logout': { who: OPEN, ok: 200 },
  'POST /api/auth/forgot-password': { who: OPEN, ok: 400 },
  'GET /api/auth/set-password/:token': { who: OPEN, ok: 200, make: () => ({ token: world.passwordToken }) },
  'POST /api/auth/set-password': { who: OPEN, ok: 400 },
  // These must work before approval, and while a new password is still needed.
  'PUT /api/auth/application': { who: SIGNED_IN },
  'POST /api/auth/change-password': { who: SIGNED_IN, ok: 400 },
  'PATCH /api/auth/profile': { who: APPROVED, ok: 400 },
  'GET /api/notifications': { who: SIGNED_IN, ok: 200 },
  'POST /api/notifications/read': { who: SIGNED_IN, ok: 200 },

  'GET /api/id-documents/:userId': { who: ID_CARD, ok: 200, make: () => ({ userId: world.owner._id }) },
  'GET /api/approvals': { who: STAFF, ok: 200 },
  'POST /api/approvals/bulk-approve': { who: STAFF, ok: 400 },
  'POST /api/approvals/:id/approve': { who: RUN_ISSUE, ok: 200, make: applicant },
  'POST /api/approvals/:id/reject': { who: RUN_ISSUE, ok: 200, make: applicant, json: { reason: 'The photo is blurry' } },

  'GET /api/admin/departments': { who: ADMIN, ok: 200 },
  'POST /api/admin/departments': { who: ADMIN, ok: 400 },
  'PATCH /api/admin/departments/:id': { who: ADMIN, ok: 200, make: here, json: { code: 'HERE' } },
  'DELETE /api/admin/departments/:id': { who: ADMIN, ok: 409, make: here },
  'POST /api/admin/departments/:id/hod': { who: ADMIN, ok: 400, make: here, form: {} },
  'DELETE /api/admin/departments/:id/hod': { who: ADMIN, ok: 200, make: departmentWithHod },
  'POST /api/admin/departments/:id/hod/promote': { who: ADMIN, ok: 400, make: here },
  'GET /api/admin/departments/:id/faculty': { who: ADMIN, ok: 200, make: here },
  'GET /api/admin/locations': { who: ADMIN, ok: 200 },
  'POST /api/admin/locations': { who: ADMIN, ok: 400 },
  'PATCH /api/admin/locations/:id': { who: ADMIN, ok: 200, make: place, json: { active: false } },
  'DELETE /api/admin/locations/:id': { who: ADMIN, ok: 200, make: place },
  'GET /api/admin/users': { who: ADMIN, ok: 200 },
  'POST /api/admin/users/:id/deactivate': { who: ADMIN, ok: 200, make: account() },
  'POST /api/admin/users/:id/reactivate': { who: ADMIN, ok: 200, make: account({ accountStatus: 'deactivated' }) },
  'POST /api/admin/users/:id/password-link': { who: ADMIN, ok: 200, make: account() },
  'DELETE /api/admin/users/:id': { who: ADMIN, ok: 200, make: account({ accountStatus: 'rejected' }) },
  'GET /api/admin/audit': { who: ADMIN, ok: 200 },
  'GET /api/issues/:id/task': { who: RUN_ISSUE, ok: 200, make: issue() },
  'POST /api/issues/:id/assign': { who: RUN_ISSUE, ok: 400, make: issue() },
  'POST /api/issues/:id/task/approve': { who: RUN_ISSUE, ok: 409, make: issue() },
  'POST /api/issues/:id/task/send-back': { who: RUN_ISSUE, ok: 409, make: issue() },
  'POST /api/issues/:id/task/cancel': { who: RUN_ISSUE, ok: 409, make: issue() },
  // The private link is the only key, so a made-up one is "not found" for everyone.
  'GET /api/tasks/:token': { who: OPEN, ok: 404, make: () => ({ token: 'nope' }) },
  'GET /api/tasks/:token/photos/:index': { who: OPEN, ok: 404, make: () => ({ token: 'nope', index: '0' }) },
  'POST /api/tasks/:token/accept': { who: OPEN, ok: 404, make: () => ({ token: 'nope' }) },
  'POST /api/tasks/:token/decline': { who: OPEN, ok: 404, make: () => ({ token: 'nope' }) },
  'POST /api/tasks/:token/start': { who: OPEN, ok: 404, make: () => ({ token: 'nope' }) },
  'POST /api/tasks/:token/submit': { who: OPEN, ok: 404, make: () => ({ token: 'nope' }) },
  'POST /api/assistant': { who: OPEN, ok: 400 },
  'GET /api/workers': { who: STAFF, ok: 200 },
  'POST /api/workers': { who: ADMIN, ok: 400 },
  'PATCH /api/workers/:id': { who: ADMIN, ok: 404, make: () => ({ id: '0'.repeat(24) }) },
  'DELETE /api/workers/:id': { who: ADMIN, ok: 404, make: () => ({ id: '0'.repeat(24) }) },
  'GET /api/admin/outbox': { who: ADMIN, ok: 200 },
  'GET /api/admin/outbox/:id': { who: ADMIN, ok: 200, make: email },
  'POST /api/admin/outbox/:id/retry': { who: ADMIN, ok: 200, make: email },
  'GET /api/admin/qr': { who: ADMIN, ok: 200 },

  'GET /api/locations': { who: APPROVED, ok: 200 },
  'GET /api/dashboard': { who: APPROVED, ok: 200 },
  'GET /api/leaderboard': { who: APPROVED, ok: 200 },
  'GET /api/insights': { who: STAFF, ok: 200 },

  'GET /api/issues': { who: APPROVED, ok: 200 },
  'GET /api/issues/mine': { who: APPROVED, ok: 200 },
  'GET /api/issues/similar': { who: APPROVED, ok: 400 },
  'GET /api/issues/export.csv': { who: STAFF, ok: 200 },
  'POST /api/issues': { who: REPORTERS, ok: 400, form: {} },
  'GET /api/issues/:id': { who: READ_ISSUE, ok: 200, make: issue() },
  'PATCH /api/issues/:id': { who: RUN_ISSUE, ok: 200, make: issue(), json: { category: 'waste' } },
  'POST /api/issues/:id/support': { who: ME_TOO, ok: 200, make: issue() },
  'POST /api/issues/:id/verify': { who: VERIFY, ok: 200, make: issue() },
  'POST /api/issues/:id/start': { who: RUN_ISSUE, ok: 200, make: issue() },
  'POST /api/issues/:id/resolve': { who: RUN_ISSUE, ok: 200, make: inProgress, form: { remark: 'Fixed the tap' }, files: ['photo'] },
  'POST /api/issues/:id/remarks': { who: RUN_ISSUE, ok: 200, make: issue(), json: { note: 'Parts are ordered' } },
  'POST /api/issues/:id/hide': { who: RUN_ISSUE, ok: 200, make: issue(), json: { kind: 'spam', reason: 'Not a real issue' } },
  'POST /api/issues/:id/move': { who: MOVE_ISSUE, ok: 200, make: issue(), json: () => ({ location: String(world.farPlace._id) }) },
  'POST /api/issues/:id/cancel': { who: OWNER_ONLY, ok: 200, make: issue() },
  'POST /api/issues/:id/confirm': { who: OWNER_ONLY, ok: 200, make: resolved, json: { stars: 4 } },
  'POST /api/issues/:id/reopen': { who: OWNER_ONLY, ok: 200, make: resolved, form: { reason: 'Still leaking' } },
}
// The website itself, present only after "npm run build".
const WEBSITE = 'GET /{*path}'

const join = (base, path) => `${base}${path}`.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1')
const listRoutes = (router, base = '') =>
  router.listRoutes().flatMap(({ path, methods, router: inner }) =>
    inner
      ? listRoutes(inner, join(base, path))
      : methods.filter((method) => method !== 'HEAD').map((method) => `${method} ${join(base, path)}`),
  )

beforeAll(async () => {
  app = await startTestApp()
  // One open server for hundreds of requests is much faster than one for each.
  server = http.createServer(app).listen(0)
  photo = await sampleImage()
  world.here = await makeDepartment('HERE')
  world.elsewhere = await makeDepartment('FAR')
  world.place = await makeLocation(world.here)
  world.farPlace = await makeLocation(world.elsewhere)
  world.admin = await makeUser('campus_admin')
  world.adminNewPassword = world.admin
  world.hodHere = await makeUser('hod', world.here)
  world.hodElsewhere = await makeUser('hod', world.elsewhere)
  world.owner = await makeUser('student', world.here)
  world.student = await makeUser('student', world.here)
  world.faculty = await makeUser('faculty', world.here)
  world.pending = await makeUser('student', world.here, { accountStatus: 'pending_approval' })
  world.rejected = await makeUser('student', world.here, { accountStatus: 'rejected', rejectReason: 'Blurry card' })
  world.deactivated = await makeUser('student', world.here, { accountStatus: 'deactivated' })
  await IdDocument.create({ user: world.owner._id, image: photo })
  world.passwordToken = await createPasswordToken((await makeUser('student', world.here))._id)
})
afterAll(async () => {
  server.closeAllConnections()
  server.close()
  await stopTestApp()
})

describe('permission matrix', () => {
  it('has a decision for every route the server offers', () => {
    const offered = [...new Set(listRoutes(app.router))].filter((route) => route !== WEBSITE)
    const decided = Object.keys(ROUTES)
    expect(offered.length).toBeGreaterThan(50)
    expect(offered.filter((route) => !decided.includes(route)), 'routes without a permission decision').toEqual([])
    expect(decided.filter((route) => !offered.includes(route)), 'decisions for routes that no longer exist').toEqual([])
  })

  const read = async ([model, id]) => JSON.stringify(await model.findById(id).lean())
  const needNewPassword = (value) => User.updateOne({ _id: world.admin._id }, { $set: { mustChangePassword: value } })

  it.each(Object.entries(ROUTES))('%s', async (name, { who, ok, make, json, form, files }) => {
    const [method, template] = name.split(' ')
    const extra = typeof json === 'function' ? json() : json
    const body = method === 'GET' ? {} : form ? { form: { ...forged(), ...form }, files } : { json: { ...forged(), ...extra } }
    const wrong = []
    const attempt = async (actor) => {
      const { subject, ...params } = (await make?.()) ?? {}
      const path = template.slice('/api'.length).replace(/:(\w+)/g, (_, key) => encodeURIComponent(String(params[key])))
      const before = subject && (await read(subject))
      // There is only one campus admin, so the same account plays both parts.
      if (actor === 'adminNewPassword') await needNewPassword(true)
      const response = await as(actor === 'anonymous' ? null : world[actor])[method.toLowerCase()](path, body)
      if (actor === 'adminNewPassword') await needNewPassword(false)

      const { status } = response
      const code = response.body?.error?.code ?? null
      const expected = OUTCOMES[who[actor]]
      if (expected) {
        if (status !== expected.status || code !== expected.code) wrong.push(`${actor}: expected ${who[actor]}, got ${status} ${code}`)
        if (subject && (await read(subject)) !== before) wrong.push(`${actor}: was refused, but something changed`)
      } else if (ok ? status !== ok : [401, 403, 404].includes(status) || status >= 500) {
        wrong.push(`${actor}: expected ${ok ?? 'to be allowed'}, got ${status} ${response.body?.error?.message ?? ''}`)
      }
    }
    // The admin goes last and alone, because their changes and the password flag would affect the others.
    await Promise.all(ACTORS.filter((actor) => world[actor] !== world.admin).map(attempt))
    await attempt('adminNewPassword')
    await attempt('admin')
    expect(wrong).toEqual([])
  })
})

describe('reporter privacy', () => {
  const people = {}
  const issues = {}
  let itPlace
  const secretsOf = ({ name, rollNo, regNo, mobile, email: address, _id }) =>
    [name, rollNo, regNo, mobile, address, String(_id)].filter(Boolean)
  const found = (response, secrets) => {
    const everything = `${response.text ?? ''}${JSON.stringify(response.body ?? '')}`
    return secrets.filter((secret) => everything.includes(secret))
  }

  beforeAll(async () => {
    const itDept = await makeDepartment('IT')
    const cseDept = await makeDepartment('CSE')
    itPlace = await makeLocation(itDept)
    // The student belongs to CSE but the problem is in IT, so the CSE HOD is "another HOD" for the issue.
    people.reporter = await makeUser('student', cseDept, { name: 'Zebulon Quillfeather', rollNo: 'ZQ-ROLL-77', mobile: '9123456701', email: 'zq.private@example.com' })
    people.teacher = await makeUser('faculty', itDept, { name: 'Ottoline Vexmoor', regNo: 'OV-REG-88', mobile: '9123456702', email: 'ov.private@example.com' })
    people.supporter = await makeUser('student', cseDept, { name: 'Peregrine Hushwood', rollNo: 'PH-ROLL-5', mobile: '9123456703', email: 'ph.private@example.com' })
    people.verifier = await makeUser('faculty', itDept, { name: 'Isadora Muffleton', regNo: 'IM-REG-6', mobile: '9123456704', email: 'im.private@example.com' })
    people.stranger = await makeUser('student', itDept)
    people.itHod = await makeUser('hod', itDept)
    people.cseHod = await makeUser('hod', cseDept)

    const reportAs = async (user) => {
      const form = { location: String(itPlace._id), category: 'water', severity: 'high', description: 'Water on the floor' }
      const response = await as(user).post('/issues', { form, files: ['photos'] })
      expect(response.status).toBe(201)
      return response.body.issue
    }
    const step = (user, id, action, body) => as(user).post(`/issues/${id}/${action}`, body).expect(200)
    const fix = { form: { remark: 'Changed the pipe' }, files: ['photo'] }

    // One issue goes through every step and one becomes overdue, so every kind of message exists.
    const { id } = (issues.done = await reportAs(people.reporter))
    await step(people.supporter, id, 'support')
    await step(people.verifier, id, 'verify')
    await step(people.itHod, id, 'start')
    await step(people.itHod, id, 'resolve', fix)
    await step(people.reporter, id, 'reopen', { form: { reason: 'Still dripping' } })
    await step(people.itHod, id, 'resolve', fix)
    await step(people.reporter, id, 'confirm', { json: { stars: 5 } })
    issues.late = await reportAs(people.teacher)
    await step(people.supporter, issues.late.id, 'support')
    await Issue.updateOne({ _id: issues.late.id }, { $set: { dueAt: new Date(Date.now() - 1000) } })
    await runEscalations()
  })

  const paths = () => [
    '/issues?limit=100',
    `/issues/${issues.done.id}`,
    `/issues/${issues.late.code}`,
    '/issues/mine',
    `/issues/similar?location=${itPlace._id}&category=water`,
    '/notifications',
    '/dashboard',
  ]

  it('never names a reporter, supporter or verifier to other students and faculty', async () => {
    const leaks = []
    for (const viewer of ['stranger', 'supporter', 'verifier', 'teacher', 'reporter']) {
      const others = ['reporter', 'teacher', 'supporter', 'verifier'].filter((key) => key !== viewer)
      const secrets = others.flatMap((key) => secretsOf(people[key]))
      for (const path of paths()) {
        const response = await as(people[viewer]).get(path)
        expect(response.status, `${viewer} ${path}`).toBe(200)
        for (const secret of found(response, secrets)) leaks.push(`${viewer} ${path}: ${secret}`)
      }
      // Searching for a name or number must not reveal who reported something either.
      if (viewer !== 'reporter') expect((await as(people[viewer]).get('/issues?q=ZQ-ROLL-77')).body.total).toBe(0)
    }
    expect(leaks).toEqual([])
  })

  it('shows the reporter to themselves, the HOD of the issue and the campus admin, also in the CSV', async () => {
    for (const viewer of [people.reporter, world.admin]) {
      const { reporter } = (await as(viewer).get(`/issues/${issues.done.id}`)).body.issue
      expect(reporter).toMatchObject({ name: 'Zebulon Quillfeather', rollNo: 'ZQ-ROLL-77', mobile: '9123456701' })
    }
    // The reporter is a CSE student, so the IT HOD gets the name but no numbers.
    const { reporter } = (await as(people.itHod).get(`/issues/${issues.done.id}`)).body.issue
    expect(reporter).toMatchObject({ name: 'Zebulon Quillfeather', rollNo: null, regNo: null, mobile: null })

    const all = ['Zebulon Quillfeather', 'ZQ-ROLL-77', 'Ottoline Vexmoor', 'OV-REG-88']
    expect(found(await as(world.admin).get('/issues/export.csv'), all)).toHaveLength(4)
    expect(found(await as(people.itHod).get('/issues/export.csv'), all).sort()).toEqual(['OV-REG-88', 'Ottoline Vexmoor', 'Zebulon Quillfeather'].sort())
  })

  it("keeps the issue and its reporter away from another department's HOD", async () => {
    const secrets = [...secretsOf(people.reporter), ...secretsOf(people.teacher), issues.done.code, issues.late.code]
    for (const path of ['/issues?limit=100', `/issues?location=${itPlace._id}`, `/issues/similar?location=${itPlace._id}&category=water`, '/issues/export.csv', '/notifications', '/insights']) {
      expect(found(await as(people.cseHod).get(path), secrets), path).toEqual([])
    }
  })

  it('sends notifications and emails without giving anyone away', async () => {
    const leaks = []
    for (const key of ['reporter', 'teacher', 'supporter', 'verifier']) {
      const secrets = secretsOf(people[key])
      const entitled = [people[key], people.itHod, world.admin]
      const notes = await Notification.find({ user: { $nin: entitled.map((user) => user._id) } }).lean()
      const emails = await EmailOutbox.find({ to: { $nin: entitled.map((user) => user.email) } }).lean()
      for (const text of [...notes.map((note) => note.text), ...emails.map((mail) => `${mail.subject} ${mail.html}`)]) {
        if (secrets.some((secret) => text.includes(secret))) leaks.push(`${key}: ${text.slice(0, 120)}`)
      }
    }
    expect(leaks).toEqual([])
    // Supporters and verifiers are told inside the app only.
    expect(await EmailOutbox.countDocuments({ to: { $in: [people.supporter.email, people.verifier.email] } })).toBe(0)
  })
})

describe('nobody can raise their own role', () => {
  const details = () => {
    serial += 1
    return { name: 'Sample Person', email: `forger${serial}@example.com`, mobile: String(6000000000 + serial), department: String(world.here._id) }
  }

  it('left every account in the matrix exactly as it was', async () => {
    for (const actor of ACTORS.filter((name) => name !== 'anonymous')) {
      const saved = await User.findById(world[actor]._id).lean()
      for (const key of ['role', 'accountStatus', 'isSample', 'sessionVersion', 'mustChangePassword']) {
        expect(saved[key], `${actor} ${key}`).toEqual(world[actor][key])
      }
      expect(String(saved.department), actor).toBe(String(world[actor].department))
      expect(saved.approvedBy, actor).toBeUndefined()
    }
    expect(await User.countDocuments({ role: 'campus_admin' })).toBe(1)
  })

  it('ignores forged fields at sign-up', async () => {
    for (const [role, own, files] of [['student', { rollNo: 'FORGE-1' }, ['idCard']], ['faculty', { regNo: 'FORGE-2' }, ['photo', 'idCard']]]) {
      const form = { ...forged(), ...details(), password: 'river-stone-9', ...own }
      const response = await as(null).post(`/auth/signup/${role}`, { form, files })
      expect(response.status).toBe(201)
      const saved = await User.findById(response.body.user.id).lean()
      expect(saved).toMatchObject({ role, accountStatus: 'pending_approval', isSample: false, sessionVersion: 0 })
      expect(saved.approvedBy).toBeUndefined()
    }
  })

  it('ignores forged fields when a rejected person applies again', async () => {
    const user = await makeUser('student', world.here, { accountStatus: 'rejected' })
    const form = { ...forged(), ...details(), rollNo: 'AGAIN-1', regNo: 'NEW-REG-1' }
    expect((await as(user).put('/auth/application', { form, files: ['idCard'] })).status).toBe(200)
    const saved = await User.findById(user._id).lean()
    expect(saved).toMatchObject({ role: 'student', accountStatus: 'pending_approval', isSample: false, rollNo: 'AGAIN-1' })
    expect(saved.regNo).toBeUndefined()
    expect(saved.approvedBy).toBeUndefined()
  })

  it('keeps role and department fixed once an account is approved', async () => {
    for (const role of ['student', 'faculty', 'hod']) {
      const department = role === 'hod' ? await makeDepartment(`F${(serial += 1)}`) : world.here
      const user = await makeUser(role, department)
      const form = { ...forged(), ...details(), department: String(world.elsewhere._id), rollNo: 'MOVE-1', regNo: 'MOVE-2' }
      expect((await as(user).put('/auth/application', { form, files: ['photo', 'idCard'] })).status).toBe(409)
      const change = { ...forged(), currentPassword: PASSWORD, newPassword: 'river-stone-9' }
      expect((await as(user).post('/auth/change-password', { json: change })).status).toBe(200)
      const reset = { ...forged(), token: await createPasswordToken(user._id), password: 'river-stone-10' }
      expect((await as(null).post('/auth/set-password', { json: reset })).status).toBe(200)

      const saved = await User.findById(user._id).lean()
      expect(saved).toMatchObject({ role, accountStatus: 'active', isSample: false, sessionVersion: 2, email: user.email })
      expect(String(saved.department)).toBe(String(department._id))
    }
  })

  it('takes the department, status and priority of a report from the server, never from the form', async () => {
    const form = { ...forged(), location: String(world.place._id), category: 'water', severity: 'low', description: 'Slow drip' }
    const response = await as(world.owner).post('/issues', { form, files: ['photos'] })
    expect(response.status).toBe(201)
    const saved = await Issue.findById(response.body.issue.id).lean()
    expect(saved).toMatchObject({ status: 'pending', priority: 0, isSample: false, verifiers: [] })
    expect(String(saved.reporter)).toBe(String(world.owner._id))
    expect(String(saved.department)).toBe(String(world.here._id))
  })
})
