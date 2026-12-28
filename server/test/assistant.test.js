import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { startTestApp, stopTestApp } from './helpers.js'

let app
beforeAll(async () => {
  app = await startTestApp()
})
afterAll(stopTestApp)

it('answers from the built-in guide in English and Telugu', async () => {
  const ask = (body) => request(app).post('/api/assistant').send(body)
  expect((await ask({ message: 'How do I report a leak?' })).body).toMatchObject({ link: '/report', source: 'guide' })
  expect((await ask({ message: 'సమస్య ఎలా రిపోర్ట్ చేయాలి', lang: 'te' })).body.reply).toContain('Send report')
  expect((await ask({ message: 'zzz' })).body.link).toBeNull()
  expect((await ask({ message: '' })).status).toBe(400)
})
