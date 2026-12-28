import { emailLayout, queueEmail } from './email.js'
import { LINK_HOURS } from './accountSecrets.js'

const passwordPath = (token) => `/set-password?token=${encodeURIComponent(token)}`
const linkRule = `The link works once and stops working after ${LINK_HOURS} hours. If it has expired, ask the campus admin for a new one.`

export const emailApproved = (user) =>
  queueEmail({
    to: user.email,
    subject: 'Your GreenCampus account is approved',
    html: emailLayout({
      title: 'Your account is approved',
      greeting: `Hello ${user.name},`,
      paragraphs: [
        user.role === 'faculty'
          ? 'You can now report problems on campus and verify the ones others report.'
          : 'You can now report problems on campus, support reports from others and follow each fix.',
        'We have deleted your ID card photo. It was used only to verify your account.',
      ],
      button: { label: 'Open GreenCampus', path: '/login' },
    }),
  })

export const emailRejected = (user, reason) =>
  queueEmail({
    to: user.email,
    subject: 'Your GreenCampus account needs a correction',
    html: emailLayout({
      title: 'Your account was not approved yet',
      greeting: `Hello ${user.name},`,
      paragraphs: ['The reviewer could not approve your account. Log in, correct your details and send them again.'],
      rows: [['Reason', reason]],
      button: { label: 'Correct my details', path: '/login' },
    }),
  })

export const emailHodAssigned = (user, department, token, { promoted = false } = {}) =>
  queueEmail({
    to: user.email,
    subject: `You are now the HOD of ${department.code} on GreenCampus`,
    html: emailLayout({
      title: `You are now the HOD of ${department.name}`,
      greeting: `Hello ${user.name},`,
      paragraphs: [
        'You can approve students and faculty of your department, work through its reported issues and see its dashboard.',
        promoted
          ? 'Your current password still works. Use the button below only if you want to choose a new one.'
          : 'Choose a password to start using your account.',
      ],
      rows: [
        ['Department', `${department.name} (${department.code})`],
        ['Log in with', user.email],
      ],
      button: { label: promoted ? 'Choose a new password' : 'Set my password', path: passwordPath(token) },
      footnote: linkRule,
    }),
  })

export const emailPasswordLink = (user, token) =>
  queueEmail({
    to: user.email,
    subject: 'Set your GreenCampus password',
    html: emailLayout({
      title: 'Set your password',
      greeting: `Hello ${user.name},`,
      paragraphs: ['The campus admin sent you this link so you can choose a new password.'],
      rows: [['Log in with', user.email]],
      button: { label: 'Set my password', path: passwordPath(token) },
      footnote: linkRule,
    }),
  })

export const emailResetLink = (user, token) =>
  queueEmail({
    to: user.email,
    subject: 'Reset your GreenCampus password',
    html: emailLayout({
      title: 'Reset your password',
      greeting: `Hello ${user.name},`,
      paragraphs: ['Someone asked to reset the password of this account. If it was not you, ignore this email.'],
      rows: [['Log in with', user.email]],
      button: { label: 'Choose a new password', path: passwordPath(token) },
      footnote: linkRule,
    }),
  })

const loginCodeHtml = (user, code) =>
  emailLayout({
    title: `Your login code is ${code}`,
    greeting: `Hello ${user.name},`,
    paragraphs: ['Type this code on the login page. It works once and stops working after 10 minutes.'],
    footnote: 'If you did not try to log in, change your password now.',
  })

export async function emailLoginCode(user, code) {
  await queueEmail({
    to: user.email,
    subject: 'Your GreenCampus login code',
    html: loginCodeHtml(user, code),
    // The outbox can be read later, so its copy never shows the code.
    outboxHtml: loginCodeHtml(user, '••••••'),
    // Without this the admin could never log in when email is not set up or stops working.
    onFailed: () => console.log(`[login code] ${code} (shown here because the email could not be sent)`),
  })
}
