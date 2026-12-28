import { CATEGORY_LABELS, SEVERITY_LABELS } from '../lib/constants.js'
import { emailLayout, photoAttachment, queueEmail } from './email.js'
import { locationView } from './locationView.js'

export const placeOf = (issue) => locationView(issue.location)?.label ?? 'Unknown place'
const oneLine = (value) => value.replace(/\s+/g, ' ').trim()

// Every issue email shows the same facts, the photo and a link to the issue.
async function send(issue, person, { subject, title, paragraphs, photo, button = 'Open the issue', rows = [] }) {
  if (!person?.email) return
  const picture = photo ?? issue.beforePhotos[0]
  await queueEmail({
    to: person.email,
    subject: oneLine(`${subject}: ${CATEGORY_LABELS[issue.category]} at ${placeOf(issue)}`),
    html: emailLayout({
      title,
      greeting: `Hello ${person.name},`,
      paragraphs,
      photo: picture,
      rows: [
        ['Issue', issue.code],
        ['Location', placeOf(issue)],
        ...(issue.exactSpot ? [['Exact spot', issue.exactSpot]] : []),
        ['Category', CATEGORY_LABELS[issue.category]],
        ['Severity', SEVERITY_LABELS[issue.severity]],
        ['Description', issue.description],
        ...rows,
      ],
      button: { label: button, path: `/issues/${issue._id}` },
    }),
    attachments: picture ? [photoAttachment(picture)] : [],
  })
}

export const emailNewIssue = (issue, manager) =>
  send(issue, manager, {
    subject: `New issue ${issue.code}`,
    title: 'A new issue was reported',
    paragraphs: ['Someone reported a problem in an area you look after. Start work when you are ready, and the reporter will be told.'],
  })

export const emailMovedIssue = (issue, manager, from) =>
  send(issue, manager, {
    subject: `Issue ${issue.code} moved to you`,
    title: 'An issue was moved to your department',
    paragraphs: ['The campus admin corrected where this problem is, so it is now yours to look after.'],
    rows: [['Moved from', from]],
  })

export const emailWorkStarted = (issue, reporter) =>
  send(issue, reporter, {
    subject: `Work started on ${issue.code}`,
    title: 'Work has started on your issue',
    paragraphs: ['Your report is being worked on. You will get another email when it is fixed.'],
  })

export const emailResolved = (issue, reporter, remark) =>
  send(issue, reporter, {
    subject: `Fixed: ${issue.code}`,
    title: 'Your issue is fixed',
    paragraphs: ['Your issue is fixed. Please check it and rate the work. If it is still broken, open the issue and tell us.'],
    photo: issue.afterPhotos.at(-1),
    rows: [['What was done', remark]],
    button: 'Check and rate the work',
  })

export const emailReopened = (issue, manager, reason, photo) =>
  send(issue, manager, {
    subject: `Still broken: ${issue.code}`,
    title: 'The reporter says this is still broken',
    paragraphs: ['This issue is back in progress because the fix did not hold.'],
    photo,
    rows: [['What is still wrong', reason]],
  })

export const emailOverdue = (issue, person, limit) =>
  send(issue, person, {
    subject: `Overdue: ${issue.code}`,
    title: 'This issue is overdue',
    paragraphs: [`It was not resolved within ${limit}, the time allowed for ${SEVERITY_LABELS[issue.severity].toLowerCase()} severity.`],
  })
