import http from 'node:http'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { io as connect } from 'socket.io-client'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { User } from '../src/models/index.js'
import { createPasswordToken } from '../src/services/accountSecrets.js'
import { notify } from '../src/services/notify.js'
import { attachRealtime, emitChanged } from '../src/services/realtime.js'
import { PASSWORD, makeDepartment, makeUser, startTestApp, stopTestApp } from './helpers.js'

let server, io, address, cse, admin
const open = []
const pause = (ms = 250) => new Promise((done) => setTimeout(done, ms))
const cookieFor = (user) =>
  `gc_session=${jwt.sign({ sub: String(user._id), v: user.sessionVersion }, config.jwtSecret, { algorithm: 'HS256', expiresIn: 3600 })}`

// Resolves with a socket that records everything it receives, or with the reason it was refused.
function join(cookie, transports = ['websocket']) {
  const socket = connect(address, { transports, forceNew: true, reconnection: false, extraHeaders: cookie ? { Cookie: cookie } : {} })
  open.push(socket)
  socket.seen = []
  socket.onAny((...message) => socket.seen.push(message))
  return new Promise((done) => {
    socket.on('connect', () => done(socket))
    socket.on('connect_error', (error) => done(error.message))
  })
}

beforeAll(async () => {
  server = http.createServer(await startTestApp())
  io = attachRealtime(server)
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  address = `http://127.0.0.1:${server.address().port}`
  cse = await makeDepartment('CSE')
  admin = await makeUser('campus_admin')
})
afterEach(() => open.splice(0).forEach((socket) => socket.disconnect()))
afterAll(async () => {
  await io.close()
  await stopTestApp()
})

describe('live updates', () => {
  it('refuses a missing, broken or ended session', async () => {
    const gone = await makeUser('student', cse, { accountStatus: 'deactivated' })
    const old = await makeUser('student', cse, { sessionVersion: 3 })
    old.sessionVersion = 2
    for (const cookie of [null, 'gc_session=nonsense', 'gc_session=%E0%A4%A', cookieFor(gone), cookieFor(old)]) {
      expect(await join(cookie), String(cookie)).toMatch(/LOGIN_REQUIRED|UNAVAILABLE/)
    }
  })

  it('closes the connection when the login runs out', async () => {
    const student = await makeUser('student', cse)
    const token = jwt.sign({ sub: String(student._id), v: 0 }, config.jwtSecret, { algorithm: 'HS256', expiresIn: 1 })
    const socket = await join(`gc_session=${token}`)
    expect(socket.connected).toBe(true)
    await pause(1300)
    expect(socket.connected).toBe(false)
  })

  it('sends a notification only to its owner, and "changed" with only the topic', async () => {
    const [a, b] = [await makeUser('student', cse), await makeUser('student', cse)]
    const [mine, polling, other] = [await join(cookieFor(a)), await join(cookieFor(a), ['polling']), await join(cookieFor(b))]
    await notify(a, { text: 'Private words', link: '/home' })
    emitChanged('issues')
    await pause()
    expect(mine.seen).toEqual([['notification'], ['changed', { topic: 'issues' }]])
    expect(polling.seen).toEqual(mine.seen)
    expect(other.seen).toEqual([['changed', { topic: 'issues' }]])
  })

  it.each([
    ['a password change', (user) => request(server).post('/api/auth/change-password').set('Cookie', cookieFor(user)).send({ currentPassword: PASSWORD, newPassword: 'brand-new-pass-1' })],
    ['a set-password link', async (user) => request(server).post('/api/auth/set-password').send({ token: await createPasswordToken(user._id), password: 'brand-new-pass-1' })],
    ['deactivation', (user) => request(server).post(`/api/admin/users/${user._id}/deactivate`).set('Cookie', cookieFor(admin))],
    ['deletion', async (user) => {
      await User.updateOne({ _id: user._id }, { $set: { accountStatus: 'pending_approval' } })
      return request(server).delete(`/api/admin/users/${user._id}`).set('Cookie', cookieFor(admin))
    }],
    ['removal as HOD', () => request(server).delete(`/api/admin/departments/${cse._id}/hod`).set('Cookie', cookieFor(admin)), 'hod'],
  ])('stops the old socket after %s', async (name, end, role = 'student') => {
    const user = await makeUser(role, cse)
    const bystander = await join(cookieFor(admin))
    const sockets = [await join(cookieFor(user)), await join(cookieFor(user), ['polling'])]
    expect((await end(user)).status).toBe(200)
    await pause()
    sockets.forEach((socket) => socket.seen.splice(0))
    await notify(user, { text: 'After', link: '/home' })
    emitChanged('people')
    await pause()
    for (const socket of sockets) expect([socket.connected, socket.seen]).toEqual([false, []])
    expect(bystander.connected).toBe(true)
    // The old cookie is refused, and a fresh login for a working account gets straight back in.
    expect(await join(cookieFor(user))).toBe('LOGIN_REQUIRED')
    const now = await User.findById(user._id)
    if (now?.accountStatus === 'active') expect((await join(cookieFor(now))).connected).toBe(true)
  })
})
