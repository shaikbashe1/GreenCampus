import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { config } from '../config.js'

const limiter = (options) =>
  rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.isTest && !process.env.TEST_RATE_LIMITS,
    handler: (req, res) =>
      res.status(429).json({ error: { message: 'Too many tries. Wait a few minutes, then try again.' } }),
    ...options,
  })

const personOrAddress = (req) => (req.user ? `user:${req.user._id}` : ipKeyGenerator(req.ip ?? ''))

// A whole campus can share one address, so failed logins are counted per address and email together.
export const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : ''
    return `${ipKeyGenerator(req.ip ?? '')}|${email.trim().toLowerCase().slice(0, 200)}`
  },
})
// Stops one visitor filling someone's inbox with reset links.
export const forgotLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : ''
    return `${ipKeyGenerator(req.ip ?? '')}|${email.trim().toLowerCase().slice(0, 200)}`
  },
})
// High enough for an enrolment day, when a whole year signs up from one address.
export const signupLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 1500 })
// Keeps the free AI allowance from being used up by one person.
export const assistantLimiter = limiter({ windowMs: 10 * 60 * 1000, limit: 60 })
export const tokenLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 60 })
export const reportLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => personOrAddress(req),
})
// Runs after loadUser. Only a verified session gets its own allowance, so a made-up cookie counts towards the address.
export const apiLimiter = limiter({ windowMs: 60 * 1000, limit: 1200, keyGenerator: (req) => personOrAddress(req) })
