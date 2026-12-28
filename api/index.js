// Entry point when the app runs on a serverless host such as Vercel, where there is no long-lived
// server. Vercel turns this one file into a function and sends every /api request to it.
// On an ordinary host, server/src/index.js is used instead and this file is ignored.
import { createApp } from '../server/src/app.js'
import { connectDb } from '../server/src/db.js'

// A function instance handles many requests, so the database connection and the app are built once
// and kept. Without this, every request would open a new connection and quickly exhaust the cluster.
let ready = null
let app = null

async function start() {
  await connectDb()
  return createApp()
}

export default async function handler(request, response) {
  try {
    ready ??= start()
    app ??= await ready
  } catch (error) {
    // The next request tries again, rather than being stuck with a failed connection for ever.
    ready = null
    app = null
    console.error('[api] could not reach the database', error)
    response.statusCode = 503
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ error: { message: 'GreenCampus is starting up. Try again in a moment.' } }))
    return
  }
  app(request, response)
}
