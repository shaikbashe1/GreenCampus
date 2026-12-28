import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import dotenv from 'dotenv'

export const ROOT = path.resolve(import.meta.dirname, '..', '..')
const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)

// Tests must never pick up real SMTP or database settings from a developer's .env.
if (!isTest) dotenv.config({ path: path.join(ROOT, '.env'), quiet: true })

const env = (key, fallback = '') => {
  const value = process.env[key]
  return value === undefined || value.trim() === '' ? fallback : value.trim()
}
const number = (key, fallback) => {
  const value = Number(env(key, String(fallback)))
  return Number.isFinite(value) && value > 0 ? value : fallback
}
const flag = (key) => ['on', 'true', '1', 'yes'].includes(env(key).toLowerCase())

const isProduction = env('NODE_ENV') === 'production'
const dataDir = path.join(ROOT, '.data')

function jwtSecret() {
  const fromEnv = env('JWT_SECRET')
  if (fromEnv) return fromEnv
  if (isTest) return 'test-secret-used-only-by-the-automated-tests'
  if (isProduction) throw new Error('Set JWT_SECRET before starting in production.')
  // Development convenience: keep one generated secret so restarts do not sign everyone out.
  const file = path.join(dataDir, 'jwt-secret')
  if (!existsSync(file)) {
    mkdirSync(dataDir, { recursive: true })
    writeFileSync(file, randomBytes(48).toString('base64url'))
  }
  return readFileSync(file, 'utf8').trim()
}

// A Gmail address with an app password is enough: the rest follows from it.
function smtpSettings() {
  const user = env('SMTP_USER')
  const gmail = /@gmail\.com$/i.test(user) && env('SMTP_HOST', 'smtp.gmail.com') === 'smtp.gmail.com'
  const from = env('SMTP_FROM', 'GreenCampus <no-reply@example.com>')
  return {
    host: gmail ? 'smtp.gmail.com' : env('SMTP_HOST'),
    port: gmail ? 587 : number('SMTP_PORT', 587),
    user,
    // Google shows app passwords in groups of four. The spaces are not part of the password.
    pass: gmail ? env('SMTP_PASS').replace(/\s+/g, '') : env('SMTP_PASS'),
    from: gmail && from.includes('@example.com') ? `GreenCampus <${user}>` : from,
    redirectTo: env('EMAIL_REDIRECT_TO'),
  }
}

export const config = {
  isTest,
  isProduction,
  // Hosts such as Render set PORT. SERVER_PORT wins, so a tool that sets PORT for the website cannot clash.
  port: number('SERVER_PORT', number('PORT', 5000)),
  dataDir,
  // Each test run gets its own folder, so two runs at once cannot delete each other's photos.
  // Photos go into the database whenever it is a shared or hosted one, so every copy of the app sees them.
  photosInDb: !isTest && Boolean(env('MONGODB_URI') || env('VERCEL') || env('PHOTOS_IN_DB')),
  uploadDir: isTest ? env('TEST_UPLOAD_DIR', path.join(dataDir, 'test-uploads', 'default')) : path.join(ROOT, 'uploads'),
  clientDist: path.join(ROOT, 'client', 'dist'),

  mongoUri: env('MONGODB_URI'),
  localMongo: { port: number('LOCAL_MONGO_PORT', 27027), dbName: 'greencampus' },

  jwtSecret: jwtSecret(),
  // Render provides RENDER_EXTERNAL_URL, so a fresh deployment has working links without extra setup.
  publicUrl: env(
    'PUBLIC_URL',
    // Vercel gives its live address without the "https://".
    env('RENDER_EXTERNAL_URL', env('VERCEL_PROJECT_PRODUCTION_URL') ? `https://${env('VERCEL_PROJECT_PRODUCTION_URL')}` : 'http://localhost:5173'),
  ).replace(/\/+$/, ''),
  timezone: env('TIMEZONE', 'Asia/Kolkata'),
  trustProxy: flag('TRUST_PROXY') || Boolean(env('RENDER')) || Boolean(env('VERCEL')),
  // A serverless host runs no long-lived process, so live updates and the minute job work differently.
  serverless: Boolean(env('VERCEL')) || flag('SERVERLESS'),
  seedOnStart: flag('SEED_ON_START'),

  admin: {
    name: env('ADMIN_NAME', 'Campus Admin'),
    email: env('ADMIN_EMAIL').toLowerCase(),
    password: env('ADMIN_PASSWORD'),
    twoFactor: flag('ADMIN_2FA'),
  },

  seed: {
    password: env('SEED_PASSWORD'),
    studentEmail: env('SEED_STUDENT_EMAIL', 'student@example.com').toLowerCase(),
    student2Email: env('SEED_STUDENT2_EMAIL', 'student2@example.com').toLowerCase(),
    facultyEmail: env('SEED_FACULTY_EMAIL', 'faculty@example.com').toLowerCase(),
    itHodEmail: env('SEED_IT_HOD_EMAIL', 'it.hod@example.com').toLowerCase(),
    cseHodEmail: env('SEED_CSE_HOD_EMAIL', 'cse.hod@example.com').toLowerCase(),
    pendingEmail: env('SEED_PENDING_EMAIL', 'pending@example.com').toLowerCase(),
  },

  // From the Google Cloud console. Without it, "Continue with Google" is hidden and its route is refused.
  google: { clientId: env('GOOGLE_CLIENT_ID') },

  smtp: smtpSettings(),

  cloudinary: {
    cloudName: env('CLOUDINARY_CLOUD_NAME'),
    apiKey: env('CLOUDINARY_API_KEY'),
    apiSecret: env('CLOUDINARY_API_SECRET'),
  },

  // Reads uploaded ID cards. Without a Gemini key it falls back to local reading, which needs no account.
  // Off during tests so they stay fast; one test switches it on.
  idCardCheck: env('ID_CARD_CHECK', isTest ? 'off' : 'on').toLowerCase() !== 'off',
  gemini: {
    apiKey: env('GEMINI_API_KEY'),
    model: env('GEMINI_MODEL', 'gemini-flash-latest'),
    // The chat wants quick replies, so it uses the lighter model.
    chatModel: env('GEMINI_CHAT_MODEL', 'gemini-flash-lite-latest'),
  },

  securityPhone: env('SECURITY_PHONE'),
  overdueMinutes: {
    high: number('OVERDUE_HIGH_MINUTES', 24 * 60),
    medium: number('OVERDUE_MEDIUM_MINUTES', 72 * 60),
    low: number('OVERDUE_LOW_MINUTES', 7 * 24 * 60),
  },
}
