import { config } from '../config.js'
import { CATEGORIES, CATEGORY_SDG } from '../lib/constants.js'
import { Department, Issue } from '../models/index.js'
import { isHod, isReporterRole } from './access.js'
import { departmentView } from './userView.js'

export const DAY = 24 * 60 * 60 * 1000
export const HOUR = 60 * 60 * 1000
export const TREND_RANGES = [7, 30, 90]

export const SDG_NAMES = {
  6: 'Clean water and sanitation',
  7: 'Affordable and clean energy',
  11: 'Sustainable cities and communities',
  12: 'Responsible consumption and production',
  13: 'Climate action',
}

// The issues a person's numbers are built from. Hidden issues never count, and an HOD sees one department.
export const analyticsScope = (user) =>
  isHod(user) ? { hidden: null, department: user.department?._id ?? null } : { hidden: null }

export const oneDecimal = (value) => Math.round(value * 10) / 10
export const averageHours = (totalMs, count) => (count ? oneDecimal(totalMs / count / HOUR) : null)
export const averageStars = (totalStars, count) => (count ? oneDecimal(totalStars / count) : null)

const isResolved = { $eq: ['$status', 'resolved'] }
const hasResolutionTime = { $and: [isResolved, { $gt: ['$resolvedAt', null] }] }

// Sums, not averages, so they can be added up by category, department or campus afterwards.
export const outcomeSums = {
  resolutionMs: { $sum: { $cond: [hasResolutionTime, { $subtract: ['$resolvedAt', '$createdAt'] }, 0] } },
  timed: { $sum: { $cond: [hasResolutionTime, 1, 0] } },
  stars: { $sum: { $ifNull: ['$rating.stars', 0] } },
  rated: { $sum: { $cond: [{ $isNumber: '$rating.stars' }, 1, 0] } },
}

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: config.timezone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

// The calendar day on campus, for example "2026-12-01".
export const dayKey = (date) => dayFormat.format(date)

function lastDays(count, now) {
  const today = Date.parse(`${dayKey(now)}T00:00:00Z`)
  return Array.from({ length: count }, (_, index) =>
    new Date(today - (count - 1 - index) * DAY).toISOString().slice(0, 10),
  )
}

const emptyCounts = () => ({ total: 0, pending: 0, in_progress: 0, resolved: 0 })

function addCounts(target, status, count) {
  target.total += count
  target[status] += count
}

const countsFromRows = (rows) => {
  const counts = emptyCounts()
  for (const row of rows) addCounts(counts, row._id, row.count)
  return counts
}

const perDay = (match, field) =>
  Issue.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { date: `$${field}`, format: '%Y-%m-%d', timezone: config.timezone } },
        count: { $sum: 1 },
      },
    },
  ])

export async function getDashboard(user, { now = new Date(), days = 30 } = {}) {
  const scope = analyticsScope(user)
  // One day more than the chart shows. Days outside the chart are dropped when the days are matched up.
  const since = new Date(now.getTime() - (days + 1) * DAY)

  const [groups, reportedRows, resolvedRows, departments, mineRows] = await Promise.all([
    Issue.aggregate([
      { $match: scope },
      {
        $group: {
          _id: { department: '$department', category: '$category', status: '$status' },
          count: { $sum: 1 },
          overdue: { $sum: { $cond: [{ $and: [{ $not: [isResolved] }, { $lt: ['$dueAt', now] }] }, 1, 0] } },
          ...outcomeSums,
        },
      },
    ]),
    perDay({ ...scope, createdAt: { $gte: since } }, 'createdAt'),
    perDay({ ...scope, status: 'resolved', resolvedAt: { $gte: since } }, 'resolvedAt'),
    Department.find(isHod(user) ? { _id: scope.department } : {}).lean(),
    isReporterRole(user)
      ? Issue.aggregate([
          { $match: { hidden: null, reporter: user._id } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
      : null,
  ])

  const totals = { ...emptyCounts(), overdue: 0 }
  const byCategory = new Map(CATEGORIES.map((category) => [category, emptyCounts()]))
  const byDepartment = new Map(
    departments.map((department) => [String(department._id), { ...emptyCounts(), stars: 0, rated: 0 }]),
  )
  const overall = { resolutionMs: 0, timed: 0, stars: 0, rated: 0 }

  for (const { _id, count, overdue, resolutionMs, timed, stars, rated } of groups) {
    addCounts(totals, _id.status, count)
    totals.overdue += overdue
    addCounts(byCategory.get(_id.category), _id.status, count)
    overall.resolutionMs += resolutionMs
    overall.timed += timed
    overall.stars += stars
    overall.rated += rated
    const entry = byDepartment.get(String(_id.department))
    if (!entry) continue
    addCounts(entry, _id.status, count)
    entry.stars += stars
    entry.rated += rated
  }

  const departmentRows = departments
    .map((department) => ({ department: departmentView(department), ...byDepartment.get(String(department._id)) }))
    .sort((a, b) => b.total - a.total || a.department.name.localeCompare(b.department.name))

  const reported = new Map(reportedRows.map((row) => [row._id, row.count]))
  const resolved = new Map(resolvedRows.map((row) => [row._id, row.count]))

  return {
    scope: isHod(user) ? 'department' : 'campus',
    department: isHod(user) ? departmentView(user.department) : null,
    totals,
    byCategory: CATEGORIES.map((category) => ({ category, ...byCategory.get(category) })),
    byDepartment: departmentRows.map(({ department, total, pending, in_progress, resolved: done }) => ({
      department,
      total,
      pending,
      in_progress,
      resolved: done,
    })),
    trend: lastDays(days, now).map((date) => ({
      date,
      reported: reported.get(date) ?? 0,
      resolved: resolved.get(date) ?? 0,
    })),
    averageResolutionHours: averageHours(overall.resolutionMs, overall.timed),
    averageRating: overall.rated ? { stars: averageStars(overall.stars, overall.rated), count: overall.rated } : null,
    ratings: departmentRows
      .filter((row) => row.rated > 0)
      .map((row) => ({ department: row.department, stars: averageStars(row.stars, row.rated), count: row.rated }))
      .sort((a, b) => b.stars - a.stars || b.count - a.count || a.department.name.localeCompare(b.department.name)),
    sdg: CATEGORIES.map((category) => ({
      goal: CATEGORY_SDG[category],
      name: SDG_NAMES[CATEGORY_SDG[category]],
      category,
      total: byCategory.get(category).total,
      resolved: byCategory.get(category).resolved,
    })),
    mine: mineRows ? countsFromRows(mineRows) : null,
  }
}
