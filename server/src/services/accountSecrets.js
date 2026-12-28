import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { HttpError } from '../lib/errors.js'
import { User } from '../models/index.js'

const ROUNDS = 10
const MINUTE = 60 * 1000
export const MAX_ADMIN_TRIES = 5
const LOCK_MS = 15 * MINUTE
const CODE_MS = 10 * MINUTE
export const LINK_HOURS = 24

// ---- Passwords ----

export const minPasswordLength = (role) => (role === 'campus_admin' ? 10 : 8)
export const hashPassword = (password) => bcrypt.hash(password, ROUNDS)

let decoyHash
// Always does one real comparison, so an unknown email takes as long as a wrong password.
export async function passwordMatches(password, hash) {
  decoyHash ??= hashPassword(randomBytes(16).toString('hex'))
  const matches = await bcrypt.compare(password, hash ?? (await decoyHash))
  return Boolean(hash) && matches
}

// ---- One-time set-password links ----

const sha256 = (value) => createHash('sha256').update(value).digest('hex')

// Only the hash is stored, so a copy of the database cannot be used to open anyone's link.
export async function createPasswordToken(userId) {
  const token = randomBytes(32).toString('base64url')
  await User.updateOne(
    { _id: userId },
    { $set: { passwordToken: { hash: sha256(token), expiresAt: new Date(Date.now() + LINK_HOURS * 60 * MINUTE) } } },
  )
  return token
}

// True for two minutes after a link was made.
export const justSentPasswordLink = (userId) =>
  User.exists({
    _id: userId,
    'passwordToken.expiresAt': { $gt: new Date(Date.now() + LINK_HOURS * 60 * MINUTE - 2 * MINUTE) },
  })

// Matches the account a link belongs to, only while the link still works.
export const usablePasswordToken = (token) => ({
  'passwordToken.hash': sha256(token),
  'passwordToken.expiresAt': { $gt: new Date() },
  accountStatus: { $ne: 'deactivated' },
  role: { $ne: 'campus_admin' },
})

// ---- Campus admin lock ----

function lockedError(until) {
  const minutes = Math.max(1, Math.ceil((until - Date.now()) / MINUTE))
  return new HttpError(429, `Too many wrong tries. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, then try again.`)
}

async function lock(userId) {
  const lockedUntil = new Date(Date.now() + LOCK_MS)
  // The count starts again from zero when the lock ends.
  await User.updateOne({ _id: userId }, { $set: { lockedUntil, failedLogins: 0 } })
  return lockedError(lockedUntil)
}

// Counts the try before the password or code is checked. Many guesses sent at once still get only five checks.
// Returns { fail, undo }: call `fail` when the guess was wrong, `undo` when it was right.
export async function claimAdminTry(user) {
  const now = new Date()
  const claimed = await User.findOneAndUpdate(
    { _id: user._id, $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
    { $inc: { failedLogins: 1 }, $unset: { lockedUntil: 1 } },
    { returnDocument: 'after' },
  )
  if (!claimed) {
    const current = await User.findById(user._id)
    throw lockedError(current?.lockedUntil ?? new Date(Date.now() + LOCK_MS))
  }
  if (claimed.failedLogins > MAX_ADMIN_TRIES) throw await lock(user._id)
  return {
    async fail() {
      if (claimed.failedLogins >= MAX_ADMIN_TRIES) throw await lock(user._id)
    },
    undo: () => User.updateOne({ _id: user._id, failedLogins: { $gt: 0 } }, { $inc: { failedLogins: -1 } }),
  }
}

export const clearAdminTries = (userId) =>
  User.updateOne({ _id: userId }, { $set: { failedLogins: 0 }, $unset: { lockedUntil: 1 } })

// ---- Two-step login codes ----

// Six digits are easy to guess from a plain hash, so the server's secret is mixed in.
const codeHash = (userId, code) => createHmac('sha256', config.jwtSecret).update(`${userId}:${code}`).digest('hex')

export async function createLoginCode(user) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await User.updateOne(
    { _id: user._id },
    { $set: { loginCode: { hash: codeHash(user._id, code), expiresAt: new Date(Date.now() + CODE_MS) } } },
  )
  const challenge = jwt.sign({ sub: String(user._id), purpose: '2fa' }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: CODE_MS / 1000,
  })
  return { code, challenge }
}

export function readChallenge(challenge) {
  try {
    const payload = jwt.verify(challenge, config.jwtSecret, { algorithms: ['HS256'] })
    if (payload.purpose === '2fa') return payload.sub
  } catch {
    // Falls through to the message below.
  }
  throw new HttpError(401, 'This login took too long. Enter your email and password again.')
}

// Uses the code up in the same step that checks it, so it works once.
export const consumeLoginCode = (userId, code) =>
  User.findOneAndUpdate(
    {
      _id: userId,
      role: 'campus_admin',
      'loginCode.hash': codeHash(userId, code),
      'loginCode.expiresAt': { $gt: new Date() },
    },
    { $set: { failedLogins: 0 }, $unset: { loginCode: 1, lockedUntil: 1 } },
    { returnDocument: 'after' },
  ).populate('department')
