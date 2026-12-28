import { config } from '../config.js'
import { CATEGORY_LABELS, SEVERITY_LABELS, STATUS_LABELS } from '../lib/constants.js'
import { Issue } from '../models/index.js'
import { canSeeContacts, resolutionHours } from './issueView.js'

const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: config.timezone,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function campusTime(value) {
  if (!value) return ''
  const part = Object.fromEntries(clock.formatToParts(new Date(value)).map(({ type, value: text }) => [type, text]))
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}`
}

const COLUMNS = [
  ['Issue ID', (issue) => issue.code],
  ['Status', (issue) => STATUS_LABELS[issue.status]],
  ['Category', (issue) => CATEGORY_LABELS[issue.category]],
  ['Severity', (issue) => SEVERITY_LABELS[issue.severity]],
  ['Priority', (issue) => issue.priority],
  ['Verified', (issue) => (issue.verifiers.length ? 'Yes' : 'No')],
  ['Me too', (issue) => issue.supporters.length],
  ['Department', (issue) => issue.department?.name],
  ['Block', (issue) => issue.location?.block],
  ['Floor', (issue) => issue.location?.floor],
  ['Room', (issue) => issue.location?.name],
  ['Exact spot', (issue) => issue.exactSpot],
  ['Description', (issue) => issue.description],
  ['Reported by', (issue) => issue.reporter?.name],
  [
    'Roll or registration number',
    (issue, viewer) => (canSeeContacts(issue.reporter, viewer) ? (issue.reporter?.rollNo ?? issue.reporter?.regNo) : ''),
  ],
  ['Reported on', (issue) => campusTime(issue.createdAt)],
  ['Due by', (issue) => campusTime(issue.dueAt)],
  ['Resolved on', (issue) => campusTime(issue.resolvedAt)],
  ['Hours to resolve', (issue) => resolutionHours(issue)],
  ['Times reopened', (issue) => issue.reopenCount],
  ['Stars', (issue) => issue.rating?.stars],
  ['Rating comment', (issue) => issue.rating?.comment],
  ['Sample', (issue) => (issue.isSample ? 'Yes' : 'No')],
]

// Text that starts like a formula gets an apostrophe, so a spreadsheet shows it instead of running it.
export function csvCell(value) {
  if (value === null || value === undefined) return ''
  let text = String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

const line = (cells) => `${cells.map(csvCell).join(',')}\r\n`

// Reads and writes a row at a time, so the file always holds every matching issue without filling memory.
export async function writeIssuesCsv(res, filter, sort, viewer) {
  const issues = Issue.find(filter)
    .sort(sort)
    // The file does not use these, and history is most of each issue's size.
    .select('-history -beforePhotos -afterPhotos')
    .populate([{ path: 'department' }, { path: 'location' }, { path: 'reporter', select: 'name rollNo regNo department' }])
    .lean()
    .cursor({ batchSize: 200 })
  const today = campusTime(new Date()).slice(0, 10)
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="greencampus-issues-${today}.csv"`,
  })
  // The byte order mark makes Excel read names and symbols correctly.
  res.write(`\uFEFF${line(COLUMNS.map(([name]) => name))}`)
  for await (const issue of issues) {
    if (res.destroyed) break
    if (!res.write(line(COLUMNS.map(([, read]) => read(issue, viewer))))) {
      await new Promise((resolve) => {
        res.once('drain', resolve)
        res.once('close', resolve)
      })
    }
  }
  res.end()
}
