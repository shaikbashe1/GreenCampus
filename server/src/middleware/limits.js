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

// A whole campus can share one address, so failed logins are counted per address and email together.
export const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${String(req.body?.email ?? '').trim().toLowerCase().slice(0, 200)}`,
})
export const signupLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 200 })
export const tokenLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 60 })
export const reportLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => String(req.user?._id ?? ipKeyGenerator(req.ip ?? '')),
})
export const apiLimiter = limiter({ windowMs: 60 * 1000, limit: 1200 })
