import { existsSync } from 'node:fs'
import path from 'node:path'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import { config } from './config.js'
import { loadUser, requireAuth } from './middleware/auth.js'
import { apiNotFound, errorHandler } from './middleware/errors.js'
import { overdueSweep } from './jobs/index.js'
import { apiLimiter } from './middleware/limits.js'
import assistantRoutes from './routes/assistant.js'
import accountRoutes from './routes/auth.js'
import adminRoutes from './routes/admin.js'
import analyticsRoutes from './routes/analytics.js'
import { storedPhoto } from './services/images.js'
import workRoutes from './routes/work.js'
import approvalRoutes from './routes/approvals.js'
import idDocumentRoutes from './routes/idDocuments.js'
import issueRoutes from './routes/issues.js'
import locationRoutes from './routes/locations.js'
import notificationRoutes from './routes/notifications.js'
import publicRoutes from './routes/public.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxy) app.set('trust proxy', 1)

  // The Google addresses are what "Sign in with Google" needs to load; its own guide lists exactly these.
  const GOOGLE_SIGN_IN = 'https://accounts.google.com/gsi/'
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
          'connect-src': ["'self'", 'ws:', 'wss:', GOOGLE_SIGN_IN],
          'script-src': ["'self'", `${GOOGLE_SIGN_IN}client`],
          'frame-src': ["'self'", GOOGLE_SIGN_IN, 'https://www.google.com'],
          'style-src': ["'self'", "'unsafe-inline'", `${GOOGLE_SIGN_IN}style`],
          'font-src': ["'self'", 'data:'],
          // A phone demo uses plain http over the laptop's address.
          'upgrade-insecure-requests': config.isProduction ? [] : null,
        },
      },
      strictTransportSecurity: config.isProduction,
      // Google's sign-in window is a pop-up, which plain "same-origin" would cut off.
      crossOriginOpenerPolicy: config.isProduction ? { policy: 'same-origin-allow-popups' } : false,
      // Google asks for this one while testing over plain http on localhost.
      referrerPolicy: { policy: config.isProduction ? 'strict-origin-when-cross-origin' : 'no-referrer-when-downgrade' },
      originAgentCluster: false,
    }),
  )
  app.use(compression())
  app.use(cookieParser())
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (req, res) => {
    const ok = mongoose.connection.readyState === mongoose.ConnectionStates.connected
    res.status(ok ? 200 : 503).json({ ok, name: 'GreenCampus', time: new Date().toISOString() })
  })

  // No long-lived process here, so the overdue check rides along with ordinary requests.
  if (config.serverless) {
    app.use('/api', (req, res, next) => {
      overdueSweep()
      next()
    })
  }

  app.use('/api', loadUser, apiLimiter)
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use('/api/public', publicRoutes)
  app.use('/api/assistant', assistantRoutes)
  app.use('/api/auth', accountRoutes)
  app.use('/api/id-documents', idDocumentRoutes)
  app.use('/api/approvals', approvalRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api/locations', locationRoutes)
  app.use('/api/issues', issueRoutes)
  app.use('/api/notifications', notificationRoutes)
  // Workers, forwarding an issue to one, and the private task link each worker gets.
  app.use('/api', workRoutes)
  // Adds /api/dashboard, /api/leaderboard and /api/insights.
  app.use('/api', analyticsRoutes)
  app.use('/api', apiNotFound)

  // Issue photos are for people with an account, so the address alone is not enough.
  app.use(
    '/uploads',
    loadUser,
    requireAuth,
    express.static(config.uploadDir, {
      index: false,
      dotfiles: 'deny',
      cacheControl: false,
      // "private" keeps these photos out of shared caches, such as a campus proxy.
      setHeaders: (res) => res.set('Cache-Control', 'private, max-age=604800, immutable'),
    }),
    // Photos kept in the database rather than on this machine's disk.
    async (req, res) => {
      const data = await storedPhoto(req.path.slice(1))
      if (!data) return res.status(404).end()
      res.set('Cache-Control', 'private, max-age=604800, immutable').type('jpeg').send(Buffer.from(data))
    },
  )

  // After "npm run build" this one server also serves the website.
  if (existsSync(path.join(config.clientDist, 'index.html'))) {
    app.use(
      express.static(config.clientDist, {
        setHeaders: (res, file) => {
          const hashed = file.includes(`${path.sep}assets${path.sep}`)
          res.set('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache')
        },
      }),
    )
    // A script from an older version is really gone. Answering with the page instead would only confuse the browser.
    app.use('/assets', (req, res) => res.status(404).end())
    app.get('/{*path}', (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')))
  }

  app.use(errorHandler)
  return app
}
