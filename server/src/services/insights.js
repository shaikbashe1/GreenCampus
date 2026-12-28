import { CATEGORIES, CATEGORY_LABELS } from '../lib/constants.js'
import { Department, Issue, Location } from '../models/index.js'
import { isHod } from './access.js'
import { DAY, HOUR, analyticsScope, averageStars, dayKey, oneDecimal } from './dashboard.js'
import { locationView } from './locationView.js'

// Plain rules over the campus's own data. Every number in the text is counted here, never estimated.
const WINDOW_DAYS = 30
const REOPEN_WINDOW_DAYS = 90
const MIN_REPEATS = 3
const MIN_REOPENS = 2
const MIN_RISE = 3
const MIN_RATINGS = 3
const MIN_REPAIRS_TO_COMPARE = 3
const MAX_PER_RULE = 8
const TONE_ORDER = { urgent: 0, advice: 1, good: 2 }

const REPEAT_ADVICE = {
  water: {
    why: 'Leaks that return to one place usually mean a worn pipe or joint, not separate faults.',
    action: 'Ask for a plumbing inspection here.',
  },
  electricity: {
    why: 'When power is wasted in one place again and again, reminders alone are not working.',
    action: 'Ask an electrician to check the wiring and switches here, and to fit a timer or motion sensor.',
  },
  waste: {
    why: 'Repeat reports usually mean the bins fill up faster than they are emptied.',
    action: 'Add a second bin here and ask for one more collection each day.',
  },
  green: {
    why: 'Repeat reports usually mean the spot is missing from the regular garden round.',
    action: "Add this spot to the gardener's weekly round and check its watering line.",
  },
  other: {
    why: 'The same place keeps coming up, so the cause is probably still there.',
    action: 'Visit this place this week and note what the reports have in common.',
  },
}

const RISING_ACTIONS = {
  water: 'Check the taps, pipes and tanks at the places reported most this week.',
  electricity: 'Add a lights and fans check to the closing round, starting with the places reported most.',
  waste: 'Compare collection times with the busiest hours and move the round if they do not match.',
  green: 'Ask the grounds team to walk the lawns and plant beds this week.',
  other: 'Read the new reports together and look for a shared cause.',
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`
const label = (category) => CATEGORY_LABELS[category].toLowerCase()

function duration(ms) {
  const hours = ms / HOUR
  if (hours < 1) return plural(Math.max(1, Math.round(ms / 60_000)), 'minute', 'minutes')
  if (hours < 48) return plural(Math.round(hours), 'hour', 'hours')
  return plural(oneDecimal(ms / DAY), 'day', 'days')
}

function stillOpen(open, count) {
  if (open === 0) return 'All of them are resolved.'
  if (open === count) return 'All of them are still open.'
  return `${open} of them ${open === 1 ? 'is' : 'are'} still open.`
}

const queueLink = (params) => `/manage/queue?${new URLSearchParams(params)}`

const isOpen = { $ne: ['$status', 'resolved'] }
const joinLocation = [
  { $lookup: { from: Location.collection.name, localField: '_id.location', foreignField: '_id', as: 'location' } },
  { $unwind: '$location' },
]

const findRepeats = (scope, since, now) =>
  Issue.aggregate([
    { $match: { ...scope, createdAt: { $gte: since } } },
    {
      $group: {
        _id: { location: '$location', category: '$category' },
        count: { $sum: 1 },
        open: { $sum: { $cond: [isOpen, 1, 0] } },
        pressing: {
          $sum: {
            $cond: [{ $and: [isOpen, { $or: [{ $eq: ['$severity', 'high'] }, { $lt: ['$dueAt', now] }] }] }, 1, 0],
          },
        },
      },
    },
    { $match: { count: { $gte: MIN_REPEATS } } },
    { $sort: { count: -1, '_id.location': 1, '_id.category': 1 } },
    { $limit: MAX_PER_RULE },
    ...joinLocation,
  ])

const findReopens = (scope, since) =>
  Issue.aggregate([
    { $match: { ...scope, reopenCount: { $gt: 0 }, createdAt: { $gte: since } } },
    { $group: { _id: { location: '$location' }, reopens: { $sum: '$reopenCount' }, issues: { $sum: 1 } } },
    { $match: { reopens: { $gte: MIN_REOPENS } } },
    { $sort: { reopens: -1, '_id.location': 1 } },
    { $limit: MAX_PER_RULE },
    ...joinLocation,
  ])

const findOverdue = (scope, now) =>
  Issue.aggregate([
    { $match: { ...scope, status: { $ne: 'resolved' }, dueAt: { $lt: now } } },
    { $sort: { dueAt: 1 } },
    { $group: { _id: '$department', count: { $sum: 1 }, dueAt: { $first: '$dueAt' }, code: { $first: '$code' } } },
  ])

const countByPeriod = (scope, since, before) =>
  Issue.aggregate([
    { $match: { ...scope, createdAt: { $gte: before } } },
    { $group: { _id: { category: '$category', recent: { $gte: ['$createdAt', since] } }, count: { $sum: 1 } } },
  ])

const findRatings = (scope) =>
  Issue.aggregate([
    { $match: { ...scope, 'rating.stars': { $gt: 0 } } },
    { $group: { _id: '$department', stars: { $sum: '$rating.stars' }, count: { $sum: 1 } } },
  ])

const repairTimeByPeriod = (scope, since, before) =>
  Issue.aggregate([
    { $match: { ...scope, status: 'resolved', resolvedAt: { $gte: before } } },
    {
      $group: {
        _id: { $gte: ['$resolvedAt', since] },
        averageMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
        count: { $sum: 1 },
      },
    },
  ])

function repeatInsight({ _id, count, open, pressing, location }) {
  const { why, action } = REPEAT_ADVICE[_id.category]
  return {
    id: `repeat-${_id.location}-${_id.category}`,
    tone: pressing > 0 ? 'urgent' : 'advice',
    category: _id.category,
    title: `${count} ${label(_id.category)} reports at ${locationView(location).label} in ${WINDOW_DAYS} days`,
    detail: `${stillOpen(open, count)} ${why}`,
    action,
    link: queueLink({ location: String(_id.location), category: _id.category }),
    weight: count,
  }
}

function reopenInsight({ _id, reopens, issues, location }) {
  return {
    id: `reopened-${_id.location}`,
    tone: 'advice',
    category: null,
    title: `Repairs at ${locationView(location).label} were reopened ${reopens} times`,
    detail: `${issues === 1 ? 'The same issue came back each time.' : `This involves ${issues} issues.`} Counted from reports of the last ${REOPEN_WINDOW_DAYS} days.`,
    action: 'Check the repair quality here in person before marking the next fix resolved.',
    link: queueLink({ location: String(_id.location) }),
    weight: reopens,
  }
}

function overdueInsight(rows, now, user, departmentOf) {
  if (rows.length === 0) return null
  const count = rows.reduce((sum, row) => sum + row.count, 0)
  const oldest = rows.reduce((first, row) => (row.dueAt < first.dueAt ? row : first))
  const late = duration(now - oldest.dueAt)
  const byDepartment = rows
    .map((row) => ({ ...departmentOf(row._id), count: row.count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
  const [most] = byDepartment
  // The campus admin does the work of an HOD in common areas and in departments that have none.
  const isOwnWork = isHod(user) || most.isCommonArea || !most.hod

  let where = ''
  if (!isHod(user)) {
    if (byDepartment.length > 1) {
      where = ` By department: ${byDepartment.map((row) => `${row.code} ${row.count}`).join(', ')}.`
    } else {
      where = count === 1 ? ` It belongs to ${most.name}.` : ` All of them belong to ${most.name}.`
    }
  }
  return {
    id: 'overdue',
    tone: 'urgent',
    category: null,
    title: count === 1 ? '1 issue is past its time limit' : `${count} issues are past their time limit`,
    detail:
      `${count === 1 ? `${oldest.code} is` : `The oldest is ${oldest.code},`} ${late} late.${where}`,
    action: isOwnWork
      ? 'Start work on the oldest one today, or add a remark that says what is holding it up.'
      : `Ask the ${most.code} HOD what is holding the work up, and agree on a date.`,
    link: queueLink({ overdue: '1', sort: 'oldest' }),
    weight: Number.MAX_SAFE_INTEGER,
  }
}

function periodCounts(rows) {
  const counts = Object.fromEntries(CATEGORIES.map((category) => [category, { recent: 0, before: 0 }]))
  for (const { _id, count } of rows) counts[_id.category][_id.recent ? 'recent' : 'before'] = count
  return counts
}

const compareText = ({ recent, before }) =>
  `${recent} in the last ${WINDOW_DAYS} days, ${before === 0 ? 'none' : before} in the ${WINDOW_DAYS} days before`

function risingInsights(counts, since) {
  // Without any earlier reports there is nothing to compare with, so a new campus is not "rising".
  const hasHistory = Object.values(counts).some(({ before }) => before > 0)
  if (!hasHistory) return []
  return CATEGORIES.filter((category) => {
    const { recent, before } = counts[category]
    return recent >= MIN_RISE && recent >= before * 1.5
  }).map((category) => ({
    id: `rising-${category}`,
    tone: 'advice',
    category,
    title: `${CATEGORY_LABELS[category]} reports are going up`,
    detail: `${compareText(counts[category])}.`,
    action: RISING_ACTIONS[category],
    link: queueLink({ category, from: dayKey(since), sort: 'newest' }),
    weight: counts[category].recent - counts[category].before,
  }))
}

const ratingInsights = (rows, user, departmentOf) =>
  rows
    .filter(({ stars, count }) => count >= MIN_RATINGS && averageStars(stars, count) < 3)
    .map(({ _id, stars, count }) => ({
      id: `rating-${_id}`,
      tone: 'advice',
      category: null,
      title: `Repairs in ${departmentOf(_id).name} are rated ${averageStars(stars, count)} out of 5`,
      detail: `Average of ${plural(count, 'rating', 'ratings')} from the people who reported the issues.`,
      action: 'Read the comments on the low-rated repairs, then check the next fix in person before closing it.',
      link: queueLink({ ...(isHod(user) ? {} : { department: String(_id) }), status: 'resolved', sort: 'newest' }),
      weight: count,
    }))

// At most one, and only when the numbers really improved.
function goodInsight(repairRows, counts, user) {
  const recent = repairRows.find((row) => row._id === true)
  const before = repairRows.find((row) => row._id === false)
  if (
    recent?.count >= MIN_REPAIRS_TO_COMPARE &&
    before?.count >= MIN_REPAIRS_TO_COMPARE &&
    recent.averageMs <= before.averageMs * 0.9 &&
    duration(recent.averageMs) !== duration(before.averageMs)
  ) {
    return {
      id: 'improved-repair-time',
      tone: 'good',
      category: null,
      title: `Repairs are faster: ${duration(recent.averageMs)} on average, down from ${duration(before.averageMs)}`,
      detail: `Based on ${plural(recent.count, 'repair', 'repairs')} in the last ${WINDOW_DAYS} days and ${before.count} in the ${WINDOW_DAYS} days before.`,
      action: isHod(user)
        ? 'Keep the current routine and share what worked with the other departments.'
        : 'Find out what changed and share it with every department.',
      link: '/manage/dashboard',
      weight: 0,
    }
  }
  const inUse = Object.values(counts).some((entry) => entry.recent > 0)
  const [drop] = CATEGORIES.filter(
    (category) => inUse && counts[category].before >= MIN_RISE && counts[category].recent <= counts[category].before / 2,
  ).sort((a, b) => counts[b].before - counts[b].recent - (counts[a].before - counts[a].recent))
  if (!drop) return null
  return {
    id: `improved-${drop}`,
    tone: 'good',
    category: drop,
    title: `${CATEGORY_LABELS[drop]} reports have dropped by half or more`,
    detail: `${counts[drop].recent === 0 ? 'None' : counts[drop].recent} in the last ${WINDOW_DAYS} days, ${counts[drop].before} in the ${WINDOW_DAYS} days before.`,
    action: 'Tell the people who reported them, so they know that reporting works.',
    link: queueLink({ category: drop, status: 'resolved', sort: 'newest' }),
    weight: 0,
  }
}

export async function getInsights(user, { now = new Date() } = {}) {
  const scope = analyticsScope(user)
  const ago = (days) => new Date(now.getTime() - days * DAY)
  const since = ago(WINDOW_DAYS)
  const before = ago(WINDOW_DAYS * 2)

  const [repeats, reopens, overdue, periods, ratings, repairs, departments] = await Promise.all([
    findRepeats(scope, since, now),
    findReopens(scope, ago(REOPEN_WINDOW_DAYS)),
    findOverdue(scope, now),
    countByPeriod(scope, since, before),
    findRatings(scope),
    repairTimeByPeriod(scope, since, before),
    Department.find({}, 'name code isCommonArea hod').lean(),
  ])
  const departmentById = new Map(departments.map((department) => [String(department._id), department]))
  const departmentOf = (id) => departmentById.get(String(id)) ?? { name: 'another department', code: 'Other' }
  const counts = periodCounts(periods)

  return [
    overdueInsight(overdue, now, user, departmentOf),
    ...repeats.map(repeatInsight),
    ...reopens.map(reopenInsight),
    ...risingInsights(counts, since),
    ...ratingInsights(ratings, user, departmentOf),
    goodInsight(repairs, counts, user),
  ]
    .filter(Boolean)
    .sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || b.weight - a.weight)
    .map(({ weight, ...insight }) => insight)
}
