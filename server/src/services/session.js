import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { User } from '../models/index.js'

export const SESSION_COOKIE = 'gc_session'
const HOUR = 60 * 60 * 1000

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  // Only on a real host. Over the laptop's IP the browser would drop a Secure cookie.
  secure: config.isProduction,
  path: '/',
})

export function startSession(res, user) {
  // The campus admin signs in again after 8 hours. Everyone else stays signed in for a week.
  const lifetime = user.role === 'campus_admin' ? 8 * HOUR : 7 * 24 * HOUR
  const token = jwt.sign({ sub: String(user._id), v: user.sessionVersion }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: Math.floor(lifetime / 1000),
  })
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: lifetime })
}

export const endSession = (res) => res.clearCookie(SESSION_COOKIE, cookieOptions())

// Returns the signed-in user, or null when the session is missing, expired or ended.
export async function userFromToken(token) {
  if (!token) return null
  let payload
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
  } catch {
    return null
  }
  // Other signed tokens, such as a two-step login challenge, are not sessions.
  if (payload.purpose) return null
  const user = await User.findById(payload.sub).populate('department')
  if (!user || user.accountStatus === 'deactivated' || user.sessionVersion !== payload.v) return null
  return user
}
