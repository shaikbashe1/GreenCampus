import nodemailer from 'nodemailer'
import { config } from '../config.js'
import { escapeHtml } from '../lib/html.js'
import { EmailOutbox } from '../models/index.js'
import { photoSource } from './images.js'

let transport = null
const inFlight = new Set()

export const smtpReady = () => Boolean(transport || config.smtp.host)

function getTransport() {
  transport ??= nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
  return transport
}

// Tests swap in a fake transport here.
export const setTransport = (next) => {
  transport = next
}

// Reserved addresses can never receive mail, so trying would only collect bounces.
const isTestAddress = (address) => /@(?:.+\.)?example\.(?:com|org|net)$|\.(?:test|invalid|localhost|example)$/i.test(address)

function reasonNotToSend(to) {
  if (!smtpReady()) return 'Email is not set up yet, so this was saved here instead.'
  if (!config.smtp.redirectTo && isTestAddress(to)) return 'This is a test address, so nothing was sent.'
  return null
}

async function deliver(entry, html, onFailed) {
  try {
    await getTransport().sendMail({
      from: config.smtp.from,
      to: config.smtp.redirectTo || entry.to,
      subject: config.smtp.redirectTo ? `[for ${entry.to}] ${entry.subject}` : entry.subject,
      html,
      attachments: await Promise.all(
        entry.attachments.map(async ({ filename, url, cid }) => ({ filename, cid, ...(await photoSource(url)) })),
      ),
    })
    await EmailOutbox.updateOne(
      { _id: entry._id },
      { $set: { state: 'sent', sentAt: new Date() }, $unset: { error: 1 }, $inc: { attempts: 1 } },
    )
  } catch (error) {
    await EmailOutbox.updateOne(
      { _id: entry._id },
      { $set: { state: 'failed', error: String(error?.message ?? error).slice(0, 500) }, $inc: { attempts: 1 } },
    ).catch(() => {})
    onFailed?.()
  }
}

function deliverInBackground(entry, html, onFailed) {
  const job = deliver(entry, html, onFailed).finally(() => inFlight.delete(job))
  inFlight.add(job)
  // A serverless host freezes the function once it has answered. This asks it to wait for the email.
  globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil?.(job)
}

// Saves the email, then sends it in the background. It never throws and never holds up a request.
// Pass `outboxHtml` when the saved copy must hide something, such as a login code.
// `onFailed` runs when the email could not be sent, including when email is not set up.
export async function queueEmail({ to, subject, html, outboxHtml, attachments = [], onFailed }) {
  try {
    const reason = reasonNotToSend(to)
    const entry = await EmailOutbox.create({
      to,
      subject,
      html: outboxHtml ?? html,
      attachments,
      sensitive: Boolean(outboxHtml),
      state: reason ? 'not_sent' : 'queued',
      error: reason ?? undefined,
    })
    if (reason) onFailed?.()
    else deliverInBackground(entry, html, onFailed)
  } catch (error) {
    console.error('[email] could not save an email to the outbox', error)
  }
}

// Used by the campus admin's outbox page. Only one click can claim an email, so it never goes out twice.
// Returns the updated entry, or null when another click got there first.
export async function retryEmail(entry) {
  const reason = reasonNotToSend(entry.to)
  const claimed = await EmailOutbox.findOneAndUpdate(
    { _id: entry._id, state: entry.state, updatedAt: entry.updatedAt },
    reason ? { $set: { state: 'not_sent', error: reason } } : { $set: { state: 'queued' }, $unset: { error: 1 } },
    { returnDocument: 'after' },
  )
  if (claimed && !reason) deliverInBackground(claimed, claimed.html)
  return claimed
}

// Lets tests and shutdown wait for emails that are still being sent.
export const flushEmails = () => Promise.allSettled([...inFlight])

const COLORS = { canopy: '#14532D', leaf: '#2F855A', paper: '#F5F7F4', ink: '#1C2B22', muted: '#52635A', line: '#D9E0D8' }

// Shared look for every email. All values are escaped here, so pass plain text.
// rows: [["Location", "IT Block, 2nd floor"]]. button: { label, path } where path is inside the app.
// photo: the saved address of a photo to show; also pass photoAttachment(photo) as an attachment.
export function emailLayout({ title, greeting, paragraphs = [], rows = [], button, photo, footnote }) {
  const href = button ? `${config.publicUrl}${button.path}` : ''
  const paragraph = (value) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">${escapeHtml(value)}</p>`
  const table = rows.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;border-top:1px solid ${COLORS.line}">${rows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid ${COLORS.line};color:${COLORS.muted};font-size:14px;vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid ${COLORS.line};font-size:16px">${escapeHtml(value)}</td></tr>`,
        )
        .join('')}</table>`
    : ''
  return `<!doctype html><html lang="en"><body style="margin:0;background:${COLORS.paper};color:${COLORS.ink};font-family:Figtree,Segoe UI,Arial,sans-serif">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border:1px solid ${COLORS.line};border-radius:8px">
<tr><td style="padding:16px 24px;background:${COLORS.canopy};color:#ffffff;font-size:16px;font-weight:600;border-radius:8px 8px 0 0">GreenCampus</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:${COLORS.canopy}">${escapeHtml(title)}</h1>
${greeting ? paragraph(greeting) : ''}${paragraphs.map(paragraph).join('')}
${photo ? `<img src="cid:photo" alt="Photo of the issue" style="display:block;width:100%;max-width:512px;border-radius:6px;margin:0 0 20px">` : ''}
${table}
${button ? `<p style="margin:0 0 16px"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 20px;background:${COLORS.leaf};color:#ffffff;text-decoration:none;border-radius:6px;font-size:16px;font-weight:600">${escapeHtml(button.label)}</a></p><p style="margin:0;font-size:14px;color:${COLORS.muted}">If the button does not work, open this link: ${escapeHtml(href)}</p>` : ''}
${footnote ? `<p style="margin:16px 0 0;font-size:14px;color:${COLORS.muted}">${escapeHtml(footnote)}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`
}

export const photoAttachment = (url) => ({ filename: 'photo.jpg', url, cid: 'photo' })
