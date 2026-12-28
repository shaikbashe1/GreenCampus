import nodemailer from 'nodemailer'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { EmailOutbox } from '../src/models/index.js'
import { flushEmails, setTransport } from '../src/services/email.js'
import { makeDepartment, makeLocation, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app, hod, student, place, photo
const as = (user) => ({
  send: (method, path) =>
    request(app)[method](`/api${path}`).set('Cookie', `gc_session=${jwt.sign({ sub: String(user._id), v: 0 }, config.jwtSecret)}`),
})
const report = (fields = {}) => {
  const call = as(student).send('post', '/issues')
  const values = { location: String(place._id), category: 'water', severity: 'low', description: 'Tap keeps dripping', ...fields }
  for (const [key, value] of Object.entries(values)) call.field(key, value)
  return call.attach('photos', photo, 'tap.jpg')
}

beforeAll(async () => {
  app = await startTestApp()
  photo = await sampleImage()
  const department = await makeDepartment('IT')
  place = await makeLocation(department)
  // Not a reserved test address, so the email really goes to the transport.
  hod = await makeUser('hod', department, { email: 'hod@college-check.ac.in' })
  student = await makeUser('student', department, { email: 'student@college-check.ac.in' })
})
beforeEach(() => EmailOutbox.deleteMany({}))
afterEach(() => setTransport(null))
afterAll(stopTestApp)

describe('email never gets in the way', () => {
  it('accepts the report when the mail server refuses, and keeps the reason in the outbox', async () => {
    setTransport({ sendMail: async () => { throw new Error('Mail server is down') } })
    expect((await report()).status).toBe(201)
    await flushEmails()
    expect(await EmailOutbox.findOne({ to: hod.email })).toMatchObject({ state: 'failed', error: 'Mail server is down', attempts: 1 })
  })

  it('answers quickly when the mail server never replies', async () => {
    let reply
    const silence = new Promise((resolve) => (reply = resolve))
    setTransport({ sendMail: () => silence })
    const started = Date.now()
    expect((await report()).status).toBe(201)
    expect(Date.now() - started).toBeLessThan(5000)
    expect((await EmailOutbox.findOne({ to: hod.email })).state).toBe('queued')
    reply()
    await flushEmails()
    expect((await EmailOutbox.findOne({ to: hod.email })).state).toBe('sent')
  })

  it('saves the email when nothing is set up', async () => {
    expect((await report()).status).toBe(201)
    expect(await EmailOutbox.findOne({ to: hod.email })).toMatchObject({ state: 'not_sent', attempts: 0 })
  })
})

describe('what people type cannot change an email', () => {
  it('escapes HTML and keeps extra headers out', async () => {
    // Builds the real message without a network, so the headers can be read.
    const builder = nodemailer.createTransport({ streamTransport: true, buffer: true })
    const messages = []
    setTransport({ sendMail: async (mail) => messages.push((await builder.sendMail({ ...mail, attachments: [] })).message.toString()) })

    const response = await report({
      description: '<img src=x onerror=alert(1)> & "quotes"',
      exactSpot: 'Near door\r\nBcc: stranger@elsewhere.test',
    })
    expect(response.status).toBe(201)
    const started = await as(hod).send('post', `/issues/${response.body.issue.id}/start`)
    expect(started.status).toBe(200)
    await flushEmails()

    expect(messages.length).toBeGreaterThanOrEqual(2)
    for (const message of messages) {
      const headers = message.slice(0, message.indexOf('\r\n\r\n'))
      expect(headers).not.toMatch(/^Bcc:/im)
      expect(headers.match(/^To:/gim)).toHaveLength(1)
    }
    for (const { html } of await EmailOutbox.find()) expect(html).not.toContain('<img src=x')
    expect((await EmailOutbox.findOne({ to: hod.email })).html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot;')
  })
})
