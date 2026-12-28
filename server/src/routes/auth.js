import { Router } from 'express'
import { config } from '../config.js'
import { HttpError, badRequest, conflict, notFound } from '../lib/errors.js'
import { email, parse, password, z } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { loginLimiter, signupLimiter, tokenLimiter } from '../middleware/limits.js'
import { uploadFields } from '../middleware/upload.js'
import { IdDocument, User } from '../models/index.js'
import { emailLoginCode } from '../services/accountEmails.js'
import {
  applicationSchemas,
  parseForm,
  refuseDuplicates,
  requireSignUpDepartment,
  signUpSchemas,
} from '../services/accountForms.js'
import { describePerson, reviewersFor, tell } from '../services/accountReview.js'
import {
  claimAdminTry,
  clearAdminTries,
  consumeLoginCode,
  createLoginCode,
  hashPassword,
  minPasswordLength,
  passwordMatches,
  readChallenge,
  usablePasswordToken,
} from '../services/accountSecrets.js'
import { prepareIdCard, removePhotos, savePhoto, storeIdCard } from '../services/images.js'
import { disconnectUser, emitChanged } from '../services/realtime.js'
import { endSession, startSession } from '../services/session.js'
import { accountView, departmentView } from '../services/userView.js'

const router = Router()

const PROFILE_PHOTO = { size: 640, field: 'photo' }
const NEED_ID_CARD = 'Add a photo of your college ID card.'
const NEED_PHOTO = 'Add a profile photo.'

router.get('/me', (req, res) => res.json({ user: req.user ? accountView(req.user) : null }))

// ---- Sign-up ----

const signUp = (role) => async (req, res) => {
  const idCard = req.files.idCard[0]
  const photo = req.files.photo?.[0]
  const form = parseForm(signUpSchemas[role], req.body, {
    ...(idCard ? {} : { idCard: NEED_ID_CARD }),
    ...(role === 'faculty' && !photo ? { photo: NEED_PHOTO } : {}),
  })
  const department = await requireSignUpDepartment(form.department)
  await refuseDuplicates(form, { advice: 'Log in instead.' })

  // Both images are decoded before the account exists, so a broken file never leaves half an account.
  const idJpeg = await prepareIdCard(idCard.buffer)
  const photoUrl = role === 'faculty' ? await savePhoto(photo.buffer, PROFILE_PHOTO) : undefined
  const { password: plain, ...details } = form
  let user
  try {
    user = await User.create({
      ...details,
      role,
      department: department._id,
      photo: photoUrl,
      passwordHash: await hashPassword(plain),
      accountStatus: 'pending_approval',
    })
    await storeIdCard(user._id, idJpeg)
  } catch (error) {
    // Includes two sign-ups sent at once: the one the database refuses leaves nothing behind.
    if (user) await User.deleteOne({ _id: user._id })
    await removePhotos(photoUrl)
    throw error
  }

  await user.populate('department')
  await tell(await reviewersFor(department._id), {
    text: `${describePerson(user)} signed up and is waiting for approval.`,
    link: '/manage/approvals',
  })
  emitChanged('people')
  startSession(res, user)
  res.status(201).json({ user: accountView(user) })
}

router.post('/signup/student', signupLimiter, uploadFields({ idCard: 1 }), signUp('student'))
router.post('/signup/faculty', signupLimiter, uploadFields({ photo: 1, idCard: 1 }), signUp('faculty'))

// A rejected person corrects their details and goes back into the queue.
router.put('/application', requireAuth, uploadFields({ photo: 1, idCard: 1 }), async (req, res) => {
  const { user: me } = req
  if (me.accountStatus !== 'rejected' || !applicationSchemas[me.role]) {
    throw conflict('Only an application that was sent back can be changed.')
  }
  const idCard = req.files.idCard[0]
  const photo = req.files.photo[0]
  const hasCard = Boolean(await IdDocument.exists({ user: me._id }))
  const form = parseForm(applicationSchemas[me.role], req.body, {
    ...(idCard || hasCard ? {} : { idCard: NEED_ID_CARD }),
    ...(me.role === 'faculty' && !photo && !me.photo ? { photo: NEED_PHOTO } : {}),
  })
  const department = await requireSignUpDepartment(form.department)
  await refuseDuplicates(form, { exceptId: me._id })

  const idJpeg = idCard ? await prepareIdCard(idCard.buffer) : null
  const photoUrl = photo && me.role === 'faculty' ? await savePhoto(photo.buffer, PROFILE_PHOTO) : null
  if (idJpeg) await storeIdCard(me._id, idJpeg)

  const { collegeEmail, ...details } = form
  const user = await User.findOneAndUpdate(
    { _id: me._id, accountStatus: 'rejected' },
    {
      $set: {
        ...details,
        ...(collegeEmail ? { collegeEmail } : {}),
        ...(photoUrl ? { photo: photoUrl } : {}),
        accountStatus: 'pending_approval',
      },
      $unset: { rejectReason: 1, ...(collegeEmail ? {} : { collegeEmail: 1 }) },
    },
    { returnDocument: 'after' },
  ).populate('department')
  if (!user) {
    await removePhotos(photoUrl)
    // If the account was approved in the meantime, the card saved a moment ago must not stay.
    if (await User.exists({ _id: me._id, accountStatus: 'active' })) await IdDocument.deleteOne({ user: me._id })
    throw conflict('Your corrected details were already sent.')
  }

  await tell(await reviewersFor(department._id), {
    text: `${describePerson(user)} corrected their details and is waiting for approval.`,
    link: '/manage/approvals',
  })
  emitChanged('people')
  res.json({ user: accountView(user) })
})

// ---- Login ----

const loginSchema = z.object({
  email,
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200, 'Enter your password.'),
})
const WRONG_LOGIN = 'That email and password do not match. Check both and try again.'

async function findByLogin(address) {
  const withSecrets = (filter) => User.findOne(filter).select('+passwordHash').populate('department')
  return (await withSecrets({ email: address })) ?? withSecrets({ collegeEmail: address })
}

router.post('/login', loginLimiter, async (req, res) => {
  const form = parse(loginSchema, req.body)
  const user = await findByLogin(form.email)
  const isAdmin = user?.role === 'campus_admin'
  const tries = isAdmin ? await claimAdminTry(user) : null

  if (!(await passwordMatches(form.password, user?.passwordHash))) {
    await tries?.fail()
    throw new HttpError(401, WRONG_LOGIN)
  }
  if (user.accountStatus === 'deactivated') {
    throw new HttpError(403, 'This account has been deactivated. Ask the campus admin for help.')
  }

  if (isAdmin && config.admin.twoFactor) {
    // Not cleared yet: wrong codes keep counting towards the same five tries.
    await tries.undo()
    const { code, challenge } = await createLoginCode(user)
    await emailLoginCode(user, code)
    return res.json({ twoFactorRequired: true, challenge })
  }
  if (isAdmin) await clearAdminTries(user._id)
  startSession(res, user)
  return res.json({ user: accountView(user) })
})

const codeSchema = z.object({
  challenge: z.string({ error: 'Enter your email and password again.' }).min(1, 'Enter your email and password again.'),
  code: z
    .string({ error: 'Enter the 6-digit code.' })
    .transform((value) => value.replace(/\s/g, ''))
    .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.')),
})

router.post('/verify-code', tokenLimiter, async (req, res) => {
  const { challenge, code } = parse(codeSchema, req.body)
  const admin = await User.findOne({ _id: readChallenge(challenge), role: 'campus_admin' })
  if (!admin) throw new HttpError(401, 'Enter your email and password again.')
  const tries = await claimAdminTry(admin)
  const user = await consumeLoginCode(admin._id, code)
  if (!user) {
    await tries.fail()
    const message = 'That code is wrong or has expired. Check it, or log in again to get a new one.'
    throw new HttpError(401, message, { fields: { code: message } })
  }
  startSession(res, user)
  res.json({ user: accountView(user) })
})

router.post('/logout', (req, res) => {
  endSession(res)
  res.json({ ok: true })
})

// ---- Passwords ----

router.post('/change-password', tokenLimiter, requireAuth, async (req, res) => {
  const form = parse(
    z.object({
      currentPassword: z.string({ error: 'Enter your current password.' }).min(1, 'Enter your current password.').max(200),
      newPassword: password(minPasswordLength(req.user.role)),
    }),
    req.body,
  )
  const { passwordHash } = await User.findById(req.user._id).select('+passwordHash')
  if (!(await passwordMatches(form.currentPassword, passwordHash))) {
    const message = 'That is not your current password.'
    throw badRequest(message, { currentPassword: message })
  }
  if (await passwordMatches(form.newPassword, passwordHash)) {
    const message = 'Choose a password that is different from the current one.'
    throw badRequest(message, { newPassword: message })
  }
  const user = await User.findOneAndUpdate(
    { _id: req.user._id, passwordHash },
    {
      $set: { passwordHash: await hashPassword(form.newPassword), mustChangePassword: false },
      $unset: { passwordToken: 1 },
      // Ends every other session. The one in use gets a fresh cookie below.
      $inc: { sessionVersion: 1 },
    },
    { returnDocument: 'after' },
  ).populate('department')
  if (!user) throw conflict('Your password was just changed somewhere else. Log in again.')
  disconnectUser(user._id)
  startSession(res, user)
  res.json({ user: accountView(user) })
})

const DEAD_LINK = 'This link has been used or has expired. Ask the campus admin to send a new one.'

router.get('/set-password/:token', tokenLimiter, async (req, res) => {
  const user = await User.findOne(usablePasswordToken(req.params.token)).populate('department')
  if (!user) throw notFound(DEAD_LINK)
  res.json({ name: user.name, email: user.email, department: departmentView(user.department) })
})

router.post('/set-password', tokenLimiter, async (req, res) => {
  const form = parse(z.object({ token: z.string({ error: DEAD_LINK }).min(1, DEAD_LINK), password: password(8) }), req.body)
  const user = await User.findOneAndUpdate(
    usablePasswordToken(form.token),
    {
      $set: { passwordHash: await hashPassword(form.password), mustChangePassword: false, failedLogins: 0 },
      $unset: { passwordToken: 1, lockedUntil: 1 },
      $inc: { sessionVersion: 1 },
    },
    { returnDocument: 'after' },
  ).populate('department')
  if (!user) throw notFound(DEAD_LINK)
  disconnectUser(user._id)
  emitChanged('people')
  startSession(res, user)
  res.json({ user: accountView(user) })
})

export default router
