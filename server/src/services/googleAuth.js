import { OAuth2Client } from 'google-auth-library'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { HttpError } from '../lib/errors.js'

const SIGNUP_MINUTES = 20
const NOT_SET_UP = 'Google sign-in is not set up on this server. Use your email and password.'
const BAD_CREDENTIAL = 'That Google sign-in did not work. Try again, or use your email and password.'
export const GOOGLE_RESTART = 'GOOGLE_RESTART'

export const googleReady = () => Boolean(config.google.clientId)

let client
// Google checks its own signature, audience, issuer and expiry inside verifyIdToken.
const realVerifier = async (credential) => {
  client ??= new OAuth2Client(config.google.clientId)
  const ticket = await client.verifyIdToken({ idToken: credential, audience: config.google.clientId })
  return ticket.getPayload()
}

let verifier = realVerifier
// Tests put a stub here so they never call Google.
export const setGoogleVerifier = (fn) => {
  verifier = fn ?? realVerifier
}

// Returns the address Google itself confirmed. Nothing the browser claims is trusted.
export async function verifiedGoogleAccount(credential) {
  if (!googleReady()) throw new HttpError(503, NOT_SET_UP)
  if (typeof credential !== 'string' || credential.length < 20 || credential.length > 8000) {
    throw new HttpError(401, BAD_CREDENTIAL)
  }
  let payload
  try {
    payload = await verifier(credential)
  } catch {
    throw new HttpError(401, BAD_CREDENTIAL)
  }
  if (!payload?.email || payload.email_verified !== true) {
    throw new HttpError(401, 'Google has not confirmed that email address. Confirm it with Google, then try again.')
  }
  return {
    email: String(payload.email).trim().toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name.trim().slice(0, 80) : '',
  }
}

// Carries the confirmed address to the sign-up form, so the browser cannot change it along the way.
export const createSignupToken = ({ email, name }) =>
  jwt.sign({ purpose: 'google_signup', email, name }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: SIGNUP_MINUTES * 60,
  })

export function readSignupToken(token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
    if (payload.purpose === 'google_signup' && payload.email) {
      return { email: String(payload.email).toLowerCase(), name: payload.name ?? '' }
    }
  } catch {
    // Falls through to the message below.
  }
  throw new HttpError(401, 'This Google sign-up took too long. Start again from the login page.', { code: GOOGLE_RESTART })
}
