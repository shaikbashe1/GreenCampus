import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { Department, User } from '../src/models/index.js'
import { createSignupToken, setGoogleVerifier } from '../src/services/googleAuth.js'
import { PASSWORD, makeDepartment, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app
let department
let image
let serial = 0

// Stands in for Google: whatever address we name is treated as confirmed.
const googleSays = (people) =>
  setGoogleVerifier(async (credential) => {
    const person = people[credential]
    if (!person) throw new Error('Google refused this token')
    return { email: person.email, name: person.name ?? 'Sample Person', email_verified: person.verified !== false }
  })

const signInWithGoogle = (credential) => request(app).post('/api/auth/google').send({ credential })

const signUp = (role, form, { files = { idCard: true }, agent = request(app) } = {}) => {
  const call = agent.post(`/api/auth/signup/${role}`)
  for (const [key, value] of Object.entries(form)) if (value !== undefined) call.field(key, String(value))
  for (const key of Object.keys(files)) call.attach(key, image, { filename: `${key}.jpg`, contentType: 'image/jpeg' })
  return call
}

const studentForm = (extra = {}) => {
  serial += 1
  return {
    name: 'Nila Varghese',
    email: `typed${serial}@example.com`,
    mobile: String(9500000000 + serial),
    rollNo: `GOOG${serial}`,
    department: String(department._id),
    ...extra,
  }
}

beforeAll(async () => {
  app = await startTestApp()
  image = await sampleImage('SAMPLE ID')
  department = await makeDepartment('CSE')
  config.google.clientId = 'test-client-id.apps.googleusercontent.com'
})
afterEach(() => setGoogleVerifier(null))
afterAll(async () => {
  config.google.clientId = ''
  await stopTestApp()
})

describe('logging in with Google', () => {
  it('logs in someone whose address already has an account', async () => {
    const person = await makeUser('student', department, { email: 'known@example.com' })
    googleSays({ 'credential-for-known-person': { email: 'KNOWN@example.com', name: 'Known Person' } })

    const response = await signInWithGoogle('credential-for-known-person')
    expect(response.status).toBe(200)
    expect(response.body.user).toMatchObject({ id: String(person._id), email: 'known@example.com' })
    expect(response.headers['set-cookie'].join()).toContain('gc_session=')

    // The session really works, so they are logged in and not just told so.
    const me = await request(app).get('/api/auth/me').set('Cookie', response.headers['set-cookie'])
    expect(me.body.user.id).toBe(String(person._id))
  })

  it('also matches a college email', async () => {
    const person = await makeUser('student', department, { email: 'main@example.com', collegeEmail: 'at.college@example.com' })
    googleSays({ 'credential-for-college-email': { email: 'at.college@example.com' } })
    expect((await signInWithGoogle('credential-for-college-email')).body.user.id).toBe(String(person._id))
  })

  it('sends someone new to the sign-up form with their address ready', async () => {
    googleSays({ 'credential-for-newcomer': { email: 'newcomer@example.com', name: 'New Comer' } })
    const response = await signInWithGoogle('credential-for-newcomer')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ needsSignup: true, signup: { email: 'newcomer@example.com', name: 'New Comer' } })
    expect(response.body.signup.token).toBeTruthy()
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('refuses a made-up token, an unconfirmed address and a deactivated account', async () => {
    await makeUser('student', department, { email: 'gone@example.com', accountStatus: 'deactivated' })
    googleSays({
      'credential-not-confirmed-yet': { email: 'unconfirmed@example.com', verified: false },
      'credential-for-deactivated': { email: 'gone@example.com' },
    })

    expect((await signInWithGoogle('made-up-token-that-is-long-enough')).status).toBe(401)
    expect((await signInWithGoogle('short')).status).toBe(401)
    expect((await signInWithGoogle('credential-not-confirmed-yet')).status).toBe(401)
    const deactivated = await signInWithGoogle('credential-for-deactivated')
    expect(deactivated.status).toBe(403)
    expect(deactivated.body.error.message).toContain('deactivated')
  })

  it('keeps the campus admin on email and password', async () => {
    const admin = await makeUser('campus_admin', null, { email: 'boss@example.com' })
    googleSays({ 'credential-for-campus-admin': { email: 'boss@example.com' } })
    const response = await signInWithGoogle('credential-for-campus-admin')
    expect(response.status).toBe(403)
    expect(response.body.error.message).toMatch(/email and password/i)
    expect(response.headers['set-cookie']).toBeUndefined()
    await User.deleteOne({ _id: admin._id })
  })

  it('is refused when Google sign-in is not set up on this server', async () => {
    const saved = config.google.clientId
    config.google.clientId = ''
    try {
      expect((await signInWithGoogle('token-anything-long-enough')).status).toBe(503)
    } finally {
      config.google.clientId = saved
    }
  })
})

describe('signing up with Google', () => {
  it('creates a waiting account with no password of its own', async () => {
    const token = createSignupToken({ email: 'fresher@example.com', name: 'Fresh Er' })
    const form = studentForm({ googleToken: token, email: 'fresher@example.com' })

    const response = await signUp('student', form)
    expect(response.status).toBe(201)
    expect(response.body.user).toMatchObject({ email: 'fresher@example.com', accountStatus: 'pending_approval', role: 'student' })

    const saved = await User.findOne({ email: 'fresher@example.com' }).select('+passwordHash')
    expect(saved.passwordHash).toBeUndefined()

    // That same address now logs straight in with Google.
    googleSays({ 'credential-for-fresher-again': { email: 'fresher@example.com' } })
    expect((await signInWithGoogle('credential-for-fresher-again')).body.user.id).toBe(String(saved._id))
  })

  it('uses the address Google confirmed, never the one typed into the form', async () => {
    const token = createSignupToken({ email: 'real@example.com', name: 'Real Person' })
    const response = await signUp('student', studentForm({ googleToken: token, email: 'someone.else@example.com' }))

    expect(response.status).toBe(201)
    expect(response.body.user.email).toBe('real@example.com')
    expect(await User.exists({ email: 'someone.else@example.com' })).toBeNull()
  })

  it('refuses a made-up or expired token and leaves no account behind', async () => {
    const expired = jwt.sign({ purpose: 'google_signup', email: 'late@example.com' }, config.jwtSecret, { expiresIn: -60 })
    const wrongPurpose = jwt.sign({ purpose: '2fa', email: 'late@example.com' }, config.jwtSecret, { expiresIn: 600 })

    for (const token of [expired, wrongPurpose, 'not-a-token']) {
      const response = await signUp('student', studentForm({ googleToken: token, email: 'late@example.com' }))
      expect(response.status).toBe(401)
      expect(response.body.error.code).toBe('GOOGLE_RESTART')
    }
    expect(await User.exists({ email: 'late@example.com' })).toBeNull()
  })

  it('still needs a password when Google was not used', async () => {
    const response = await signUp('student', studentForm({ password: undefined }))
    expect(response.status).toBe(400)
    expect(response.body.error.fields.password).toBeTruthy()
  })
})

describe('a Google account at the password form', () => {
  it('is told to use the Google button instead', async () => {
    const token = createSignupToken({ email: 'nopassword@example.com', name: 'No Password' })
    expect((await signUp('student', studentForm({ googleToken: token }))).status).toBe(201)

    const response = await request(app).post('/api/auth/login').send({ email: 'nopassword@example.com', password: PASSWORD })
    expect(response.status).toBe(401)
    expect(response.body.error.message).toContain('Continue with Google')
  })

  it('does not say that about an HOD who has not opened their link yet', async () => {
    const quiet = await makeDepartment('ECE')
    await User.create({ name: 'Dr Waiting', email: 'waiting.hod@example.com', mobile: '9811111111', regNo: 'W-1', role: 'hod', department: quiet._id, accountStatus: 'active' })
    const response = await request(app).post('/api/auth/login').send({ email: 'waiting.hod@example.com', password: PASSWORD })
    expect(response.status).toBe(401)
    expect(response.body.error.message).not.toContain('Continue with Google')
    await Department.deleteOne({ _id: quiet._id })
  })
})
