import { HttpError, forbidden } from '../lib/errors.js'
import { SESSION_COOKIE, userFromToken } from '../services/session.js'

// Sets req.user when there is a valid session. Never refuses anyone.
export async function loadUser(req, res, next) {
  req.user = await userFromToken(req.cookies?.[SESSION_COOKIE])
  next()
}

// Signed in, in any account state. Use it only where a waiting or rejected person must get through.
export function requireAuth(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Log in to continue.', { code: 'LOGIN_REQUIRED' })
  next()
}

// Signed in, approved and with their own password. This is the normal guard for every feature.
export function requireActive(req, res, next) {
  requireAuth(req, res, () => {})
  if (req.user.accountStatus !== 'active') {
    const message =
      req.user.accountStatus === 'rejected'
        ? 'Your account was not approved. Correct your details and send them again.'
        : 'Your account is waiting for approval.'
    throw new HttpError(403, message, { code: 'NOT_APPROVED' })
  }
  if (req.user.mustChangePassword) {
    throw new HttpError(403, 'Choose a new password first.', { code: 'PASSWORD_CHANGE_REQUIRED' })
  }
  next()
}

// Approved and holding one of these roles.
export const requireRole =
  (...roles) =>
  (req, res, next) => {
    requireActive(req, res, () => {})
    if (!roles.includes(req.user.role)) throw forbidden()
    next()
  }

export const requireStaff = requireRole('hod', 'campus_admin')
export const requireCampusAdmin = requireRole('campus_admin')
export const requireReporter = requireRole('student', 'faculty')
