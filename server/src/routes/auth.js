import { Router } from 'express'
import { config } from '../config.js'
import { HttpError, badRequest, conflict, notFound } from '../lib/errors.js'
import { email, mobile, parse, password, z } from '../lib/validate.js'
import { requireActive, requireAuth } from '../middleware/auth.js'
import { forgotLimiter, loginLimiter, signupLimiter, tokenLimiter } from '../middleware/limits.js'
import { uploadFields } from '../middleware/upload.js'
import { IdDocument, User } from '../models/index.js'
import { emailLoginCode, emailResetLink } from '../services/accountEmails.js'
import {
  applicationSchemas,
  parseForm,
  refuseDuplicates,
  requireSignUpDepartment,
  signUpSchemas,
} from '../services/accountForms.js'
import { describePerson, reviewersFor, tell } from '../services/accountReview.js'
import { checkIdCard } from '../services/idCardCheck.js'
import {
  claimAdminTry,
  clearAdminTries,
  consumeLoginCode,
  createLoginCode,
  createPasswordToken,
  justSentPasswordLink,
  hashPassword,
  minPasswordLength,
  passwordMatches,
  readChallenge,
  usablePasswordToken,
} from '../services/accountSecrets.js'
import { createSignupToken, readSignupToken, verifiedGoogleAccount } from '../services/googleAuth.js'
import { prepareIdCard, removePhotos, savePhoto, storeIdCard } from '../services/images.js'
import { disconnectUser, emitChanged } from '../services/realtime.js'
import { endSession, startSession } from '../services/session.js'
import { accountView, departmentView } from '../services/userView.js'

const router = Router()

const PROFILE_PHOTO = { size: 640, field: 'photo' }
const NEED_ID_CARD = 'Add a photo of your college ID card.'
const NEED_PHOTO = 'Add a profile photo.'

// Refuses a card that does not show this person's name and number. Reading is switched off during tests.
async function refuseWrongIdCard(idJpeg, person) {
  if (!config.idCardCheck) return
  const check = await checkIdCard(idJpeg, person)
  if (!check.ok) throw badRequest(check.reason, { idCard: check.reason })
}

router.get('/me', (req, res) => res.json({ user: req.user ? accountView(req.user) : null }))

// ---- Sign-up ----

// Google has already proved the address, so these sign-ups choose no password.
const googleSignUpSchemas = {
  student: signUpSchemas.student.omit({ password: true }),
  faculty: signUpSchemas.faculty.omit({ password: true }),
}

const signUp = (role) => async (req, res) => {
  const idCard = req.files.idCard[0]
  const photo = req.files.photo?.[0]
  const google = req.body?.googleToken ? readSignupToken(req.body.googleToken) : null
  const form = parseForm(
    google ? googleSignUpSchemas[role] : signUpSchemas[role],
    // The address comes from the token Google signed, never from the form.
    google ? { ...req.body, email: google.email } : req.body,
    {
      ...(idCard ? {} : { idCard: NEED_ID_CARD }),
      ...(role === 'faculty' && !photo ? { photo: NEED_PHOTO } : {}),
    },
  )
  const department = await requireSignUpDepartment(form.department)
  await refuseDuplicates(form, { advice: 'Log in instead.' })

  // Both images are decoded before the account exists, so a broken file never leaves half an account.
  const idJpeg = await prepareIdCard(idCard.buffer)
  // Reads the card and checks it really carries this person's name and number before the account exists.
  await refuseWrongIdCard(idJpeg, { name: form.name, idNumber: form.rollNo ?? form.regNo, role })
  const photoUrl = role === 'faculty' ? await savePhoto(photo.buffer, PROFILE_PHOTO) : undefined
  const { password: plain, ...details } = form
  let user
  try {
    user = await User.create({
      ...details,
      role,
      department: department._id,
      photo: photoUrl,
      // A Google account has no password of its own, so there is no hash to store.
      passwordHash: plain ? await hashPassword(plain) : undefined,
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

// Checks a card without creating anything, so the sign-up screen can show the result straight away.
// The image is never stored here.
router.post(
  '/check-id-card',
  signupLimiter,
  uploadFields({ idCard: 1 }),
  async (req, res) => {
    const idCard = req.files.idCard[0]
    if (!idCard) throw badRequest(NEED_ID_CARD, { idCard: NEED_ID_CARD })
    const { name, idNumber } = parse(
      z.object({ name: z.string().trim().max(80).default(''), idNumber: z.string().trim().max(30).default('') }),
      req.body,
    )
    const check = config.idCardCheck
      ? await checkIdCard(await prepareIdCard(idCard.buffer), { name, idNumber, role: 'student' })
      : { ok: true, engine: 'unchecked' }
    res.json({ ok: check.ok, reason: check.reason ?? null, found: check.found ?? null, checked: check.engine !== 'unchecked' })
  },
)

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
  if (idJpeg) await refuseWrongIdCard(idJpeg, { name: form.name, idNumber: form.rollNo ?? form.regNo, role: me.role })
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

// An approved person changes their own mobile number or photo. Name and ID numbers were checked against the card, so they stay.
router.patch('/profile', requireActive, uploadFields({ photo: 1 }), async (req, res) => {
  const { user: me } = req
  const form = parse(z.object({ mobile: mobile.optional() }), req.body)
  const photo = req.files.photo?.[0]
  if (!form.mobile && !photo) throw badRequest('Change your mobile number or choose a new photo.')
  if (form.mobile) await refuseDuplicates(form, { exceptId: me._id })

  const photoUrl = photo ? await savePhoto(photo.buffer, PROFILE_PHOTO) : null
  let user
  try {
    user = await User.findOneAndUpdate(
      { _id: me._id, accountStatus: 'active' },
      { $set: { ...form, ...(photoUrl ? { photo: photoUrl } : {}) } },
      { returnDocument: 'after' },
    ).populate('department')
  } catch (error) {
    await removePhotos(photoUrl)
    throw error
  }
  if (!user) {
    await removePhotos(photoUrl)
    throw conflict('Your account has just changed. Log in again.')
  }
  if (photoUrl) await removePhotos(me.photo)
  emitChanged('people')
  res.json({ user: accountView(user) })
})

// ---- Login ----

const loginSchema = z.object({
  email,
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200, 'Enter your password.'),
})
const WRONG_LOGIN = 'That email and password do not match. Check both and try again.'
const USE_GOOGLE = 'This account was created with Google. Use the "Continue with Google" button to log in.'
const DEACTIVATED = 'This account has been deactivated. Ask the campus admin for help.'

async function findByLogin(address) {
  const withSecrets = (filter) => User.findOne(filter).select('+passwordHash').populate('department')
  return (await withSecrets({ email: address })) ?? withSecrets({ collegeEmail: address })
}

// Students and faculty always choose a password unless they signed up with Google. An HOD who has not
// opened their emailed link also has no hash, so the role is what tells the two apart.
const isGoogleOnly = (user) => Boolean(user) && !user.passwordHash && (user.role === 'student' || user.role === 'faculty')

router.post('/login', loginLimiter, async (req, res) => {
  const form = parse(loginSchema, req.body)
  const user = await findByLogin(form.email)
  const isAdmin = user?.role === 'campus_admin'
  const tries = isAdmin ? await claimAdminTry(user) : null

  if (!(await passwordMatches(form.password, user?.passwordHash))) {
    await tries?.fail()
    throw new HttpError(401, isGoogleOnly(user) ? USE_GOOGLE : WRONG_LOGIN)
  }
  if (user.accountStatus === 'deactivated') throw new HttpError(403, DEACTIVATED)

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

// Logs in the person Google confirmed, or sends a newcomer on to sign up with that same address.
router.post('/google', loginLimiter, async (req, res) => {
  const { email: address, name } = await verifiedGoogleAccount(req.body?.credential)
  const user = await findByLogin(address)
  if (!user) {
    return res.json({ needsSignup: true, signup: { email: address, name, token: createSignupToken({ email: address, name }) } })
  }
  if (user.role === 'campus_admin') {
    throw new HttpError(403, 'The campus admin logs in with an email and password, not with Google.')
  }
  if (user.accountStatus === 'deactivated') throw new HttpError(403, DEACTIVATED)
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

const DEAD_LINK = 'This link has been used or has expired. Ask for a new one with "Forgot password?" on the login page.'

// The answer is the same whether or not the address has an account, so this cannot be used to find out who is registered.
router.post('/forgot-password', forgotLimiter, async (req, res) => {
  const form = parse(z.object({ email }), req.body)
  const user = await findByLogin(form.email)
  // The campus admin's account is never opened by an emailed link alone.
  if (user && user.role !== 'campus_admin' && user.accountStatus !== 'deactivated') {
    // A second press must not replace the link that is already on its way.
    if (!(await justSentPasswordLink(user._id))) await emailResetLink(user, await createPasswordToken(user._id))
  }
  res.json({ ok: true })
})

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
