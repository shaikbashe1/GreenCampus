import { BADGES } from '../lib/constants.js'
import { Department, Issue, User } from '../models/index.js'
import { isReporterRole } from './access.js'
import { averageHours, averageStars, outcomeSums } from './dashboard.js'
import { departmentView } from './userView.js'

const TOP_STUDENTS = 5

// Credit comes from issues that are resolved right now. A reopened issue stops counting until it is fixed again.
const CREDITED = { hidden: null, status: 'resolved' }

const highestBadge = (resolved) => BADGES.findLast((badge) => resolved >= badge.threshold)?.name ?? null

export function badgeProgress(resolved) {
  const next = BADGES.find((badge) => resolved < badge.threshold)
  return {
    resolved,
    badges: BADGES.map(({ key, name, threshold }) => ({ key, name, threshold, earned: resolved >= threshold })),
    next: next ? { name: next.name, remaining: next.threshold - resolved } : null,
  }
}

const topStudents = () =>
  Issue.aggregate([
    { $match: CREDITED },
    // The newest resolved date is the moment this person reached their current count.
    { $group: { _id: '$reporter', resolved: { $sum: 1 }, reachedAt: { $max: '$resolvedAt' } } },
    // Best first, so only the first few people are looked up instead of everyone who ever reported.
    { $sort: { resolved: -1, reachedAt: 1, _id: 1 } },
    {
      $lookup: {
        from: User.collection.name,
        localField: '_id',
        foreignField: '_id',
        pipeline: [
          { $match: { role: 'student', accountStatus: 'active' } },
          { $project: { name: 1, department: 1 } },
        ],
        as: 'student',
      },
    },
    { $unwind: '$student' },
    { $limit: TOP_STUDENTS },
    { $sort: { resolved: -1, reachedAt: 1, 'student.name': 1 } },
  ])

const missingLast = (a, b, compare) => {
  if (a === null || b === null) return (a === null) - (b === null)
  return compare(a, b)
}

function rankDepartments(departments, rows) {
  const byId = new Map(rows.map((row) => [String(row._id), row]))
  return departments
    .filter((department) => !department.isCommonArea)
    .map((department) => {
      const row = byId.get(String(department._id))
      return {
        department: departmentView(department),
        total: row?.total ?? 0,
        resolved: row?.resolved ?? 0,
        resolutionRate: row ? Math.round((row.resolved / row.total) * 1000) / 1000 : null,
        averageResolutionHours: row ? averageHours(row.resolutionMs, row.timed) : null,
        averageRating: row ? averageStars(row.stars, row.rated) : null,
      }
    })
    .sort(
      (a, b) =>
        missingLast(a.resolutionRate, b.resolutionRate, (x, y) => y - x) ||
        missingLast(a.averageResolutionHours, b.averageResolutionHours, (x, y) => x - y) ||
        missingLast(a.averageRating, b.averageRating, (x, y) => y - x) ||
        a.department.name.localeCompare(b.department.name),
    )
    .map((row, index) => ({ rank: index + 1, ...row }))
}

export async function getLeaderboard(user) {
  const [students, departmentRows, departments, mine] = await Promise.all([
    topStudents(),
    Issue.aggregate([
      { $match: { hidden: null } },
      {
        $group: {
          _id: '$department',
          total: { $sum: 1 },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
          ...outcomeSums,
        },
      },
    ]),
    Department.find().lean(),
    isReporterRole(user) ? Issue.countDocuments({ ...CREDITED, reporter: user._id }) : null,
  ])
  const departmentById = new Map(departments.map((department) => [String(department._id), department]))

  return {
    students: students.map((row, index) => ({
      rank: index + 1,
      name: row.student.name,
      department: departmentView(departmentById.get(String(row.student.department))),
      resolved: row.resolved,
      badge: highestBadge(row.resolved),
      isMe: String(row._id) === String(user._id),
    })),
    departments: rankDepartments(departments, departmentRows),
    me: mine === null ? null : badgeProgress(mine),
  }
}
