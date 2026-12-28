import mongoose from 'mongoose'
import { config } from '../config.js'
import { CATEGORIES, SEVERITIES, STATUSES } from '../lib/constants.js'
import { badRequest } from '../lib/errors.js'
import { Department, Location } from '../models/index.js'
import { isHod, isStaff } from './access.js'

// Issues marked duplicate or spam are left out of every list and count.
export const VISIBLE = { hidden: null }

// The issues this person may see. An HOD sees only their own department.
export const scopeFor = (user) =>
  isHod(user) ? { ...VISIBLE, department: user.department?._id ?? user.department ?? null } : { ...VISIBLE }

// The query string can repeat a name, which arrives as an array. Use the first plain value.
function one(value) {
  const first = Array.isArray(value) ? value.find((item) => typeof item === 'string') : value
  if (typeof first !== 'string') return undefined
  const trimmed = first.trim()
  return trimmed === '' ? undefined : trimmed
}

function many(value) {
  const parts = Array.isArray(value) ? value : [value]
  return [
    ...new Set(
      parts
        .filter((item) => typeof item === 'string')
        .flatMap((item) => item.split(','))
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ]
}

const badFilter = (name, message) => badRequest(message, { [name]: message })
const isOn = (value) => ['1', 'true', 'yes'].includes(one(value)?.toLowerCase())

function choices(name, value, allowed) {
  const picked = many(value)
  if (picked.some((item) => !allowed.includes(item))) {
    throw badFilter(name, `That ${name} filter is not one of the choices. Clear it and pick again.`)
  }
  return picked
}

export function idFilter(name, value) {
  const id = one(value)
  if (!id) return undefined
  if (!/^[0-9a-f]{24}$/i.test(id)) throw badFilter(name, `That ${name} is not one of the choices. Clear it and pick again.`)
  return new mongoose.Types.ObjectId(id)
}

const zoneClock = new Intl.DateTimeFormat('en-US', {
  timeZone: config.timezone,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

// How far campus time is ahead of UTC at this moment, in milliseconds.
function zoneOffset(date) {
  const parts = Object.fromEntries(zoneClock.formatToParts(date).map(({ type, value }) => [type, Number(value)]))
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  return wall - Math.floor(date.getTime() / 1000) * 1000
}

// Midnight on campus for a date like "2026-12-31", plus a number of days.
export function campusDayStart(name, value, addDays = 0) {
  const day = one(value)
  if (!day) return undefined
  const utc = new Date(`${day}T00:00:00Z`)
  const isReal = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(utc.getTime()) && utc.toISOString().startsWith(day)
  if (!isReal) throw badFilter(name, 'Use a date like 2026-12-31.')
  utc.setUTCDate(utc.getUTCDate() + addDays)
  const guess = new Date(utc.getTime() - zoneOffset(utc))
  return new Date(utc.getTime() - zoneOffset(guess))
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Every word must appear somewhere: the code, description, exact spot, place or department.
async function searchConditions(value) {
  const words = (one(value) ?? '')
    .replace(/\p{Cc}/gu, ' ')
    .slice(0, 100)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
  if (words.length === 0) return []
  const [locations, departments] = await Promise.all([
    Location.find().select('block floor name').lean(),
    Department.find().select('name code').lean(),
  ])
  const idsMatching = (items, fields, word) =>
    items
      .filter((item) => fields.some((field) => String(item[field] ?? '').toLowerCase().includes(word.toLowerCase())))
      .map((item) => item._id)
  return words.map((word) => {
    const contains = { $regex: escapeRegex(word), $options: 'i' }
    return {
      $or: [
        { code: contains },
        { description: contains },
        { exactSpot: contains },
        { location: { $in: idsMatching(locations, ['block', 'floor', 'name'], word) } },
        { department: { $in: idsMatching(departments, ['name', 'code'], word) } },
      ],
    }
  })
}

// Turns the query string into a MongoDB filter that already respects what this person may see.
// Ids are real ObjectIds, so the result also works inside an aggregation $match.
export async function buildIssueFilter(query = {}, user) {
  const and = []

  const categories = choices('category', query.category, CATEGORIES)
  if (categories.length) and.push({ category: { $in: categories } })

  const severities = choices('severity', query.severity, SEVERITIES)
  if (severities.length) and.push({ severity: { $in: severities } })

  const statuses = choices('status', query.status, [...STATUSES, 'open']).flatMap((status) =>
    status === 'open' ? ['pending', 'in_progress'] : [status],
  )
  // Naming all three changes no result, but lets the queue index supply the order when no status is picked.
  and.push({ status: { $in: statuses.length ? [...new Set(statuses)] : STATUSES } })

  const department = idFilter('department', query.department)
  if (department) and.push({ department })

  const location = idFilter('location', query.location)
  if (location) and.push({ location })

  const block = one(query.block)
  if (block) and.push({ location: { $in: await Location.find({ block }).distinct('_id') } })

  const from = campusDayStart('from', query.from)
  if (from) and.push({ createdAt: { $gte: from } })
  const to = campusDayStart('to', query.to, 1)
  if (to) and.push({ createdAt: { $lt: to } })

  if (isOn(query.overdue)) and.push({ status: { $ne: 'resolved' }, dueAt: { $lt: new Date() } })
  if (isOn(query.verified)) and.push({ 'verifiers.0': { $exists: true } })

  and.push(...(await searchConditions(query.q)))

  return and.length ? { ...scopeFor(user), $and: and } : scopeFor(user)
}

const SORTS = {
  priority: { priority: -1, createdAt: 1, _id: 1 },
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
}

export const sortFor = (query = {}, user) =>
  (Object.hasOwn(SORTS, one(query.sort) ?? '') && SORTS[one(query.sort)]) || SORTS[isStaff(user) ? 'priority' : 'newest']

export function pagingFrom(query = {}) {
  const whole = (value, fallback, max) => {
    const number = Math.floor(Number(one(value)))
    return Number.isFinite(number) && number >= 1 ? Math.min(number, max) : fallback
  }
  const page = whole(query.page, 1, 100_000)
  const limit = whole(query.limit, 20, 100)
  return { page, limit, skip: (page - 1) * limit }
}
