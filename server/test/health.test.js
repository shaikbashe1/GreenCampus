import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { config } from '../src/config.js'
import { makeDepartment, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app
let cookie
beforeAll(async () => {
  app = await startTestApp()
  const student = await makeUser('student', await makeDepartment('CSE'))
  cookie = `gc_session=${jwt.sign({ sub: String(student._id), v: 0 }, config.jwtSecret)}`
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

it('reports an unreachable database', async () => {
  const state = vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(0)
  const response = await request(app).get('/api/health')
  state.mockRestore()
  expect(response.status).toBe(503)
  expect(response.body.ok).toBe(false)
})

describe('broken requests are the sender’s fault, never a server error', () => {
  it.each([
    ['a broken address', () => request(app).get('/api/issues/%E0%A4%A').set('Cookie', cookie)],
    ['unfinished JSON', () => request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":')],
    ['an unknown charset', () => request(app).post('/api/auth/login').set('Content-Type', 'application/json; charset=nope').send('{}')],
    ['an unknown encoding', () => request(app).post('/api/auth/login').set('Content-Type', 'application/json').set('Content-Encoding', 'nope').send('{}')],
  ])('%s', async (_, send) => {
    const response = await send()
    expect(response.status).toBeGreaterThanOrEqual(400)
    expect(response.status).toBeLessThan(500)
    expect(response.body.error.message).toBeTruthy()
  })
})

describe('issue photos', () => {
  it('open only for people with an account, and stay out of shared caches', async () => {
    await writeFile(path.join(config.uploadDir, 'example.jpg'), await sampleImage())
    expect((await request(app).get('/uploads/example.jpg')).status).toBe(401)

    const photo = await request(app).get('/uploads/example.jpg').set('Cookie', cookie)
    expect(photo.status).toBe(200)
    expect(photo.headers['content-type']).toBe('image/jpeg')
    expect(photo.headers['cache-control']).toContain('private')
    expect(photo.headers['cache-control']).not.toContain('public')
  })

  it('cannot be used to reach other files', async () => {
    for (const address of ['/uploads/..%2f..%2f.env', '/uploads/%2e%2e/%2e%2e/.env', '/uploads/.hidden']) {
      const response = await request(app).get(address).set('Cookie', cookie)
      expect([400, 403, 404]).toContain(response.status)
      expect(response.text ?? '').not.toContain('SECRET')
    }
  })
})
