const LOCALE = 'en-IN'
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const dateFormat = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

export const formatDate = (value) => (value ? dateFormat.format(new Date(value)) : '')
export const formatDateTime = (value) => (value ? dateTimeFormat.format(new Date(value)) : '')

// "2 hours ago", "yesterday", or "in 3 days".
export function timeAgo(value) {
  if (!value) return ''
  const seconds = (new Date(value).getTime() - Date.now()) / 1000
  const size = Math.abs(seconds)
  if (size < 45) return 'just now'
  if (size < 3600) return relative.format(Math.round(seconds / 60), 'minute')
  if (size < 86400) return relative.format(Math.round(seconds / 3600), 'hour')
  if (size < 86400 * 30) return relative.format(Math.round(seconds / 86400), 'day')
  return formatDate(value)
}

// 0.4 becomes "24 minutes", 30 becomes "1.3 days".
export function formatHours(hours) {
  if (hours === null || hours === undefined) return 'Not enough data'
  if (hours < 1) return plural(Math.max(1, Math.round(hours * 60)), 'minute')
  if (hours < 24) return plural(Math.round(hours * 10) / 10, 'hour')
  return plural(Math.round((hours / 24) * 10) / 10, 'day')
}

export const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`
export const percent = (share) => `${Math.round((share ?? 0) * 100)}%`
