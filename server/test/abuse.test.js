import { mkdir, readdir } from 'node:fs/promises'
import path from 'node:path'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { AuditLog, Counter, Department, IdDocument, Issue, User } from '../src/models/index.js'
import { createPasswordToken } from '../src/services/accountSecrets.js'
import { makeDepartment, makeLocation, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app, cse, place, admin, hod, faculty, student, others, photo

const cookieFor = (user) =>
  `gc_session=${jwt.sign({ sub: String(user._id), v: user.sessionVersion }, config.jwtSecret, { algorithm: 'HS256', expiresIn: 3600 })}`
const call = (user, method, path) => {
  const sent = request(app)[method](`/api${path}`)
  return user ? sent.set('Cookie', cookieFor(user)) : sent
}
const files = async () => (await readdir(config.uploadDir)).length
const statuses = (responses) => responses.map((response) => response.status).sort()
const report = (parts, field = 'photos', user = student) => {
  let sent = call(user, 'post', '/issues').field({ location: String(place._id), category: 'water', severity: 'low', description: 'Leak' })
  for (const [buffer, filename = 'a.jpg', contentType = 'image/jpeg'] of parts) sent = sent.attach(field, buffer, { filename, contentType })
  return sent
}
const newIssue = async () => (await report([[photo]]).expect(201)).body.issue.id
const resolve = (id, user = hod) =>
  call(user, 'post', `/issues/${id}/resolve`).field('remark', 'Fixed').attach('photo', photo, 'after.jpg')

let next = 0
const signUp = (role, extra = {}) => {
  next += 1
  const form = {
    name: `Person ${next}`, email: `person${next}@example.com`, mobile: String(7000000000 + next), department: String(cse._id),
    password: 'long-enough-1', ...(role === 'student' ? { rollNo: `NEW${next}` } : { regNo: `NEW${next}` }), ...extra,
  }
  const sent = request(app).post(`/api/auth/signup/${role}`).field(form).attach('idCard', photo, 'id.jpg')
  return role === 'faculty' ? sent.attach('photo', photo, 'me.jpg') : sent
}

beforeAll(async () => {
  // Other test files save photos at the same time, and these tests count files, so they need their own folder.
  config.uploadDir = path.join(config.uploadDir, 'abuse')
  await mkdir(config.uploadDir, { recursive: true })
  app = await startTestApp()
  photo = await sampleImage()
  cse = await makeDepartment('CSE')
  place = await makeLocation(cse)
  admin = await makeUser('campus_admin')
  hod = await makeUser('hod', cse)
  faculty = await makeUser('faculty', cse)
  student = await makeUser('student', cse)
  others = await Promise.all(Array.from({ length: 5 }, () => makeUser('student', cse)))
})
afterAll(stopTestApp)

describe('uploads', () => {
  it('refuses everything that is not a real photo and leaves nothing behind', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="50" height="50"><image xlink:href="file:///C:/Windows/win.ini" width="50" height="50"/></svg>')
    const huge = await sharp({ create: { width: 9000, height: 7000, channels: 3, background: 'red' } }).png().toBuffer()
    const cases = {
      svg: [[svg, 'a.svg', 'image/svg+xml']],
      'svg labelled jpeg': [[svg]],
      pdf: [[Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n')]],
      tiff: [[await sharp(photo).tiff().toBuffer()]],
      text: [[Buffer.from('hello')]],
      truncated: [[photo.subarray(0, Math.floor(photo.length / 2))]],
      empty: [[Buffer.alloc(0)]],
      'over 5 MB': [[Buffer.concat([photo, Buffer.alloc(5 * 1024 * 1024)])]],
      'too many pixels': [[huge, 'a.png', 'image/png']],
      'good then broken': [[photo], [Buffer.from('nope')]],
      'too many files': [[photo], [photo], [photo], [photo]],
    }
    const before = [await files(), await Issue.countDocuments()]
    for (const [name, parts] of Object.entries(cases)) {
      const response = await report(parts)
      expect(response.status, name).toBe(400)
      expect(response.body.error.fields.photos, name).toBeTruthy()
    }
    const wrong = await report([[photo]], 'pictures')
    expect([wrong.status, wrong.body.error.message]).toEqual([400, expect.stringContaining('wrong place')])
    expect([await files(), await Issue.countDocuments()]).toEqual(before)

    const people = await User.countDocuments()
    const refused = await request(app).post('/api/auth/signup/faculty')
      .field({ name: 'A', email: 'broken@example.com', mobile: '7111111111', department: String(cse._id), password: 'long-enough-1', regNo: 'BROKEN1' })
      .attach('photo', photo, 'me.jpg').attach('idCard', svg, { filename: 'id.jpg', contentType: 'image/jpeg' })
    expect(refused.body.error.fields.idCard).toBeTruthy()
    expect([await User.countDocuments(), await IdDocument.countDocuments(), await files()]).toEqual([people, 0, before[0]])
  })

  it('answers a cut-off or malformed form with 400', async () => {
    const part = '--zz\r\nContent-Disposition: form-data; name="photos"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\nhalf'
    for (const [type, body] of [['multipart/form-data', 'x'], ['multipart/form-data; boundary=zz', part], ['multipart/form-data; boundary=zz', '']]) {
      const response = await call(student, 'post', '/issues').set('Content-Type', type).send(body)
      expect(response.status, type + body).toBe(400)
    }
  })

  it('accepts other photo formats and removes location data', async () => {
    const located = await sharp(photo).withExif({ IFD0: { Make: 'SamplePhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '16/1 30/1 0/1' } }).jpeg().toBuffer()
    expect((await sharp(located).metadata()).exif).toBeTruthy()
    const { body } = await report([[located], [await sharp(photo).webp().toBuffer(), 'b.webp', 'image/webp'], [await sharp(photo).png().toBuffer(), 'c.png', 'image/png']]).expect(201)
    for (const url of body.issue.beforePhotos) {
      const saved = await sharp(`${config.uploadDir}/${url.split('/').pop()}`).metadata()
      expect([saved.format, saved.exif]).toEqual(['jpeg', undefined])
    }
    const joined = await request(app).post('/api/auth/signup/student')
      .field({ name: 'Gps', email: 'gps@example.com', mobile: '7222222222', rollNo: 'GPS1', department: String(cse._id), password: 'long-enough-1' })
      .attach('idCard', located, 'id.jpg').expect(201)
    const card = await IdDocument.findOne({ user: joined.body.user.id })
    expect((await sharp(Buffer.from(card.image)).metadata()).exif).toBeUndefined()
  })
})

describe('races have exactly one winner', () => {
  it('Me too, Start work, resolve, and confirm against reopen', async () => {
    const id = await newIssue()
    const taps = await Promise.all(Array.from({ length: 20 }, () => call(others[0], 'post', `/issues/${id}/support`)))
    expect(statuses(taps)).toEqual([200, ...Array(19).fill(409)])
    expect((await Issue.findById(id)).priority).toBe(1)

    const starts = await Promise.all([hod, admin, hod].map((user) => call(user, 'post', `/issues/${id}/start`)))
    expect(statuses(starts)).toEqual([200, 409, 409])

    const before = await files()
    expect(statuses(await Promise.all([resolve(id), resolve(id, admin)]))).toEqual([200, 409])
    expect(await files()).toBe(before + 1)

    const answers = await Promise.all([
      call(student, 'post', `/issues/${id}/confirm`).send({ stars: 5 }),
      call(student, 'post', `/issues/${id}/reopen`).field('reason', 'Still broken').attach('photo', photo, 'again.jpg'),
    ])
    expect(statuses(answers)).toEqual([200, 409])
    const saved = await Issue.findById(id)
    expect(Boolean(saved.rating)).toBe(saved.status === 'resolved')
    expect(await files()).toBe(before + 1 + (saved.status === 'resolved' ? 0 : 1))
  })

  it('gives reports sent together different codes, even the very first ones', async () => {
    await Promise.all([Issue.deleteMany({}), Counter.deleteMany({})])
    const sent = await Promise.all([...others, student, faculty].map((user) => report([[photo]], 'photos', user)))
    expect(new Set(sent.map((response) => response.body.issue.code)).size).toBe(7)
  })

  it('approval, approval against rejection, and a one-time link', async () => {
    for (const second of ['approve', 'reject']) {
      const person = (await signUp('student').expect(201)).body.user
      await AuditLog.deleteMany({})
      const both = await Promise.all([
        call(hod, 'post', `/approvals/${person.id}/approve`),
        call(admin, 'post', `/approvals/${person.id}/${second}`).send({ reason: 'Card is blurred' }),
      ])
      expect(statuses(both)).toEqual([200, 409])
      expect(await AuditLog.countDocuments()).toBe(1)
      const saved = await User.findById(person.id)
      expect(Boolean(await IdDocument.exists({ user: person.id }))).toBe(saved.accountStatus === 'rejected')
    }
    const token = await createPasswordToken(faculty._id)
    const uses = await Promise.all(['first-pass-1', 'other-pass-2'].map((password) => call(null, 'post', '/auth/set-password').send({ token, password })))
    expect(statuses(uses)).toEqual([200, 404])
    faculty = await User.findById(faculty._id)
  })

  it('sign-ups with the same details', async () => {
    const [people, photos, cards] = [await User.countDocuments(), await files(), await IdDocument.countDocuments()]
    const both = await Promise.all([signUp('faculty', { email: 'same@example.com' }), signUp('faculty', { email: 'same@example.com' })])
    expect(statuses(both)).toEqual([201, 409])
    expect(both.find((response) => response.status === 409).body.error.fields.email).toBeTruthy()
    expect([await User.countDocuments(), await files(), await IdDocument.countDocuments()]).toEqual([people + 1, photos + 1, cards + 1])
  })

  it('two HODs for one department, with and without replacing someone', async () => {
    const ece = await makeDepartment('ECE')
    const assign = (n, replace) => call(admin, 'post', `/admin/departments/${ece._id}/hod`)
      .field({ name: `Hod ${n}`, email: `newhod${n}@example.com`, mobile: String(6000000000 + n), regNo: `HOD${n}`, ...(replace ? { replace: 'true' } : {}) })
      .attach('photo', photo, 'p.jpg').attach('idCard', photo, 'i.jpg')
    for (const [round, replace] of [[1, false], [3, true], [5, true]]) {
      const photos = await files()
      const both = await Promise.all([assign(round, replace), assign(round + 1, replace)])
      expect(statuses(both), JSON.stringify(both.map((response) => response.body))).toEqual([201, 409])
      expect(both.find((response) => response.status === 409).body.error.message).toMatch(/HOD of ECE/)
      const active = await User.find({ role: 'hod', department: ece._id, accountStatus: 'active' })
      expect(active).toHaveLength(1)
      expect((await Department.findById(ece._id)).hod).toEqual(active[0]._id)
      expect(await files()).toBe(photos + 1)
    }
  })
})

describe('hostile input', () => {
  const values = [{ $ne: null }, { $gt: '' }, ['a', 'b'], [], 7, true, null, '\u0000', 'a\u0000b', '$where', '__proto__', '\ud800', 'x'.repeat(40_000)]
  const queries = ['q[$regex]=.*', 'q[]=a', 'q=a&q=b', 'q=%00', 'q=a%00b', 'q=(((', `q=${'x'.repeat(5000)}`, 'status[$ne]=x', 'status=a&status=b', 'role[$ne]=student',
    'department[$ne]=x', 'department=%00', 'state[$gt]=', 'page=-1&limit=-5', 'page=1e400', 'page=99999999999&limit=9999', 'limit[$gt]=1', 'location=x&category=x', 'loc=%F0']
  const ids = ['x', '%00', '%E0%A4%A', '..%2f..%2f.env', '[object Object]', '{"$ne":null}', '0'.repeat(24), 'a'.repeat(3000)]

  const check = (response, label) => {
    expect(response.status, `${label} -> ${response.text?.slice(0, 200)}`).toBeLessThan(500)
    expect(response.text ?? '', label).not.toMatch(/node_modules|\.js:\d|Cast to|BSON|E11000|Mongo|ValidationError|Invalid input/)
  }

  it('in every list and search', async () => {
    const lists = ['/public/map', '/public/options', '/auth/me', '/approvals', '/admin/departments', '/admin/locations', '/admin/users', '/admin/audit',
      '/admin/outbox', '/admin/qr', '/locations', '/issues', '/issues/mine', '/issues/similar', '/issues/export.csv', '/notifications', '/dashboard', '/leaderboard', '/insights']
    for (const path of lists) {
      const answers = await Promise.all(queries.map((query) => call(admin, 'get', `${path}?${query}`)))
      answers.forEach((response, index) => check(response, `${path}?${queries[index].slice(0, 60)}`))
    }
    // Operators in the address never widen what an HOD can see.
    const other = await makeLocation(await makeDepartment('MECH'))
    await Issue.create({ code: 'GC-9000', reporter: student._id, department: other.department, location: other._id, category: 'water', severity: 'low', description: 'x', beforePhotos: ['/uploads/x.jpg'], dueAt: new Date() })
    for (const query of ['', '?department[$ne]=x', '?status[$ne]=x', `?department=${other.department}`]) {
      const { body } = await call(hod, 'get', `/issues${query}`)
      expect(body.items.some((issue) => issue.code === 'GC-9000'), query).toBe(false)
    }
  }, 60_000)

  it('in every address', async () => {
    const routes = [['get', '/issues/ID'], ['patch', '/issues/ID'], ['post', '/issues/ID/start'], ['post', '/issues/ID/hide'], ['post', '/issues/ID/move'], ['post', '/issues/ID/remarks'],
      ['post', '/issues/ID/support'], ['post', '/issues/ID/confirm'], ['post', '/issues/ID/reopen'], ['post', '/issues/ID/resolve'], ['get', '/id-documents/ID'], ['post', '/approvals/ID/approve'],
      ['post', '/approvals/ID/reject'], ['patch', '/admin/departments/ID'], ['delete', '/admin/departments/ID'], ['post', '/admin/departments/ID/hod'], ['post', '/admin/departments/ID/hod/promote'],
      ['delete', '/admin/departments/ID/hod'], ['get', '/admin/departments/ID/faculty'], ['patch', '/admin/locations/ID'], ['delete', '/admin/locations/ID'], ['post', '/admin/users/ID/deactivate'],
      ['post', '/admin/users/ID/reactivate'], ['post', '/admin/users/ID/password-link'], ['get', '/admin/outbox/ID'], ['post', '/admin/outbox/ID/retry'], ['get', '/auth/set-password/ID']]
    for (const [method, route] of routes) {
      const answers = await Promise.all(ids.map((id) => call(admin, method, route.replace('ID', id))))
      answers.forEach((response, index) => {
        check(response, `${method} ${route} ${ids[index].slice(0, 30)}`)
        expect(response.status, `${method} ${route} ${ids[index].slice(0, 30)}`).toBeGreaterThanOrEqual(400)
      })
    }
  }, 60_000)

  it('in every body', async () => {
    const issue = await Issue.findOne({ code: { $ne: 'GC-9000' } })
    const waiting = (await signUp('student').expect(201)).body.user
    const bodies = [
      [null, 'post', '/auth/login', ['email', 'password']],
      [null, 'post', '/auth/verify-code', ['challenge', 'code']],
      [null, 'post', '/auth/set-password', ['token', 'password']],
      [null, 'post', '/auth/signup/student', ['name', 'email', 'mobile', 'rollNo', 'department', 'password', 'collegeEmail']],
      [null, 'post', '/auth/signup/faculty', ['name', 'email', 'mobile', 'regNo', 'department', 'password']],
      [student, 'post', '/auth/change-password', ['currentPassword', 'newPassword']],
      [student, 'put', '/auth/application', ['name', 'email']],
      [student, 'post', '/issues', ['location', 'exactSpot', 'category', 'severity', 'description']],
      [student, 'post', `/issues/${issue._id}/confirm`, ['stars', 'comment']],
      [student, 'post', `/issues/${issue._id}/reopen`, ['reason']],
      [admin, 'patch', `/issues/${issue._id}`, ['category']],
      [admin, 'post', `/issues/${issue._id}/move`, ['location', 'note']],
      [admin, 'post', `/issues/${issue._id}/resolve`, ['remark']],
      [admin, 'post', `/approvals/${waiting.id}/reject`, ['reason'], [{ $ne: null }, ['a'], 7, null, '\u0000', 'x'.repeat(40_000)]],
      [admin, 'post', '/approvals/bulk-approve', ['ids'], [{ $ne: null }, 'x', [{ $ne: null }], ['x'], null, 7]],
      [admin, 'post', '/admin/departments', ['name', 'code']],
      [admin, 'post', '/admin/locations', ['department', 'block', 'floor', 'name']],
      [admin, 'post', `/admin/departments/${cse._id}/hod`, ['name', 'email', 'replace']],
      [admin, 'post', `/admin/departments/${cse._id}/hod/promote`, ['userId', 'replace']],
      [admin, 'post', '/notifications/read', ['ids'], [{ $ne: null }, 'x', [{ $ne: null }], 7]],
    ]
    for (const [user, method, path, fields, list = values] of bodies) {
      for (const value of list) {
        const response = await call(user, method, path).send(Object.fromEntries(fields.map((field) => [field, value])))
        check(response, `${path} ${JSON.stringify(value)?.slice(0, 40)}`)
        expect(response.status, `${path} ${JSON.stringify(value)?.slice(0, 40)}`).toBeGreaterThanOrEqual(400)
      }
      const odd = [['application/json', '{"a":'], ['application/json', '[]'], ['application/json', '"x"'], ['application/json', '{"__proto__":{"role":"campus_admin"}}'],
        ['application/json; charset=nope', '{}'], ['text/plain', 'hello'], ['application/x-www-form-urlencoded', 'a=b'], ['application/xml', '<a/>']]
      if (path === '/notifications/read') continue // An empty body there means "mark everything read".
      for (const [type, body] of odd) {
        const response = await call(user, method, path).set('Content-Type', type).send(body)
        check(response, `${path} ${type} ${body}`)
        expect(response.status, `${path} ${type} ${body}`).toBeGreaterThanOrEqual(400)
      }
    }
    expect((await User.findById(waiting.id)).accountStatus).toBe('pending_approval')
    expect((await User.findById(hod._id)).accountStatus).toBe('active')
  }, 90_000)

  it('never lets a sign-up choose its own role or status, and drops invisible characters', async () => {
    const { body } = await signUp('student', { name: 'Ra\u0000vi\u0007 Kumar', role: 'campus_admin', accountStatus: 'active', isSample: 'true' }).expect(201)
    expect(body.user).toMatchObject({ name: 'Ravi Kumar', role: 'student', accountStatus: 'pending_approval', isSample: false })
  })
})

describe('rate limits', () => {
  beforeAll(() => {
    process.env.TEST_RATE_LIMITS = '1'
  })
  afterAll(() => {
    delete process.env.TEST_RATE_LIMITS
  })
  const login = (email, password = 'wrong-password') => request(app).post('/api/auth/login').send({ email, password })

  it('limits failed logins per address and email, and lets the next person in', async () => {
    for (let count = 0; count < 10; count += 1) expect((await login(others[0].email)).status).toBe(401)
    const blocked = await login(` ${others[0].email.toUpperCase()} `, 'sample-pass-123')
    expect(blocked.status).toBe(429)
    expect(blocked.body.error.message).toBe('Too many tries. Wait a few minutes, then try again.')
    expect((await login(others[1].email, 'sample-pass-123')).status).toBe(200)
    // Without a trusted proxy, a made-up address header changes nothing.
    expect((await login(others[0].email).set('X-Forwarded-For', '203.0.113.9')).status).toBe(429)
    expect((await request(app).post('/api/auth/login').send({ email: { toString: 1 }, password: 'x' })).status).toBe(400)
  })

  it('gives each signed-in person their own allowance, but not a made-up cookie', async () => {
    const left = async (cookie) => {
      const response = await request(app).get('/api/public/options').set('Cookie', cookie ?? '')
      return Number(/r=(\d+)/.exec(response.headers.ratelimit)[1])
    }
    const anonymous = await left()
    expect(await left('gc_session=made-up-1')).toBe(anonymous - 1)
    expect(await left('gc_session=made-up-2')).toBe(anonymous - 2)
    expect(await left(cookieFor(others[2]))).toBe(1199)
    expect(await left(cookieFor(others[3]))).toBe(1199)
    expect(await left()).toBe(anonymous - 3)
  })
})
