import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { startTestApp, stopTestApp } from './helpers.js'

let app
beforeAll(async () => {
  app = await startTestApp()
})
afterAll(stopTestApp)

it('answers the health check and unknown addresses in JSON', async () => {
  const health = await request(app).get('/api/health')
  expect(health.status).toBe(200)
  expect(health.body.ok).toBe(true)

  const missing = await request(app).get('/api/nope')
  expect(missing.status).toBe(404)
  expect(missing.body.error.message).toBeTruthy()
})

it('does not serve photos to people who are not logged in', async () => {
  const response = await request(app).get('/uploads/anything.jpg')
  expect(response.status).toBe(401)
})
