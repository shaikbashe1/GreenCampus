import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { makeDepartment, makeLocation, makeUser, loginAs, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app, lab, student, other

beforeAll(async () => {
  app = await startTestApp()
  const department = await makeDepartment('IT')
  lab = await makeLocation(department)
  student = await makeUser('student', department)
  other = await makeUser('student', department)
})
afterAll(stopTestApp)

describe('profile, cancel and dashboard range', () => {
  it('changes the mobile number and refuses one already used', async () => {
    const me = await loginAs(app, student)
    const ok = await me.patch('/api/auth/profile').field('mobile', '9000000001')
    expect(ok.status).toBe(200)
    expect(ok.body.user.mobile).toBe('9000000001')
    const them = await loginAs(app, other)
    expect((await them.patch('/api/auth/profile').field('mobile', '9000000001')).status).toBeGreaterThanOrEqual(400)
    expect((await me.patch('/api/auth/profile').field('name', 'Someone Else')).status).toBe(400)
    expect((await request(app).patch('/api/auth/profile')).status).toBe(401)
  })

  it('lets only the reporter cancel a pending report, once', async () => {
    const me = await loginAs(app, student)
    const them = await loginAs(app, other)
    const made = await me
      .post('/api/issues')
      .field('location', String(lab._id))
      .field('category', 'water')
      .field('severity', 'low')
      .field('description', 'Dripping tap')
      .attach('photos', await sampleImage(), 'a.jpg')
    const { id } = made.body.issue
    expect(made.body.issue.can.cancel).toBe(true)
    expect((await them.post(`/api/issues/${id}/cancel`)).status).toBe(403)
    expect((await me.post(`/api/issues/${id}/cancel`)).status).toBe(200)
    expect((await me.post(`/api/issues/${id}/cancel`)).status).toBe(404)
    expect((await me.get('/api/issues/mine')).body.total).toBe(0)
  })

  it('sizes the trend by days', async () => {
    const me = await loginAs(app, student)
    expect((await me.get('/api/dashboard?days=7')).body.trend).toHaveLength(7)
    expect((await me.get('/api/dashboard?days=5000')).body.trend).toHaveLength(30)
  })
})
