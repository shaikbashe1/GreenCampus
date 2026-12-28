import { canManageDepartment, isCampusAdmin, sameId } from './access.js'
import { locationView } from './locationView.js'
import { departmentView } from './userView.js'

// What each view needs loaded. Lists use the short one.
export const SUMMARY_POPULATE = [{ path: 'department' }, { path: 'location' }]
export const ISSUE_POPULATE = [
  ...SUMMARY_POPULATE,
  { path: 'reporter', select: 'name role department rollNo regNo mobile', populate: { path: 'department' } },
  { path: 'resolvedBy', select: 'name role' },
  { path: 'history.actor', select: 'name role' },
]

const includesId = (list, user) => (list ?? []).some((item) => sameId(item, user))

export const resolutionHours = (issue) =>
  issue.resolvedAt ? Math.round((new Date(issue.resolvedAt) - new Date(issue.createdAt)) / 360_000) / 10 : null

function reactions(issue, viewer) {
  const isMine = sameId(issue.reporter, viewer)
  const supportedByMe = includesId(issue.supporters, viewer)
  const verifiedByMe = includesId(issue.verifiers, viewer)
  const open = issue.status !== 'resolved'
  return {
    isMine,
    supportedByMe,
    verifiedByMe,
    // The reporter still has to say if it is fixed.
    needsCheck: isMine && !open && !issue.rating,
    can: {
      support: viewer?.role === 'student' && open && !isMine && !supportedByMe,
      verify: viewer?.role === 'faculty' && open && !isMine && !verifiedByMe,
    },
  }
}

export function summaryView(issue, viewer) {
  return {
    id: String(issue._id),
    code: issue.code,
    category: issue.category,
    severity: issue.severity,
    description: issue.description,
    status: issue.status,
    priority: issue.priority,
    verified: (issue.verifiers ?? []).length > 0,
    supportCount: (issue.supporters ?? []).length,
    verifyCount: (issue.verifiers ?? []).length,
    reopenCount: issue.reopenCount ?? 0,
    overdue: issue.status !== 'resolved' && new Date(issue.dueAt) < new Date(),
    dueAt: issue.dueAt,
    createdAt: issue.createdAt,
    resolvedAt: issue.resolvedAt ?? null,
    photo: issue.beforePhotos?.[0] ?? null,
    department: departmentView(issue.department),
    location: locationView(issue.location),
    exactSpot: issue.exactSpot ?? null,
    isSample: Boolean(issue.isSample),
    ...reactions(issue, viewer),
  }
}

// Staff act by name. Everyone else stays anonymous, because names are for the HOD and campus admin only.
function whoDid(entry, issue, viewer) {
  if (!entry.actor) return 'GreenCampus'
  if (sameId(entry.actor, viewer)) return 'You'
  if (entry.actorRole === 'hod' || entry.actorRole === 'campus_admin') {
    return entry.actor.name ?? (entry.actorRole === 'hod' ? 'The HOD' : 'The campus admin')
  }
  if (sameId(entry.actor, issue.reporter)) return 'The reporter'
  return entry.actorRole === 'faculty' ? 'A faculty member' : 'A student'
}

// An HOD sees the name on every issue in their department, but roll, registration and mobile numbers only for
// people of their own department. The campus admin and the person themselves see everything.
export const canSeeContacts = (person, viewer) =>
  sameId(person, viewer) || canManageDepartment(viewer, person?.department)

function reporterView(reporter, viewer) {
  if (!reporter?.name) return null
  const contacts = canSeeContacts(reporter, viewer)
  return {
    id: String(reporter._id),
    name: reporter.name,
    role: reporter.role,
    department: departmentView(reporter.department),
    rollNo: (contacts && reporter.rollNo) || null,
    regNo: (contacts && reporter.regNo) || null,
    mobile: (contacts && reporter.mobile) || null,
  }
}

export function detailView(issue, viewer) {
  const summary = summaryView(issue, viewer)
  const manages = canManageDepartment(viewer, issue.department)
  const history = issue.history ?? []
  const open = issue.status !== 'resolved'
  return {
    ...summary,
    beforePhotos: [...(issue.beforePhotos ?? [])],
    afterPhotos: [...(issue.afterPhotos ?? [])],
    remark: history.findLast((entry) => entry.action === 'resolved')?.note ?? null,
    resolvedBy: issue.resolvedBy?.name ? { name: issue.resolvedBy.name, role: issue.resolvedBy.role } : null,
    resolutionHours: resolutionHours(issue),
    rating: issue.rating
      ? { stars: issue.rating.stars, comment: issue.rating.comment ?? null, at: issue.rating.at }
      : null,
    reporter: summary.isMine || manages ? reporterView(issue.reporter, viewer) : null,
    history: history.map((entry) => ({
      id: String(entry._id),
      action: entry.action,
      note: entry.note ?? null,
      photo: entry.photo ?? null,
      at: entry.at,
      who: whoDid(entry, issue, viewer),
    })),
    can: {
      ...summary.can,
      start: manages && issue.status === 'pending',
      resolve: manages && issue.status === 'in_progress',
      setCategory: manages && open,
      remark: manages,
      // Finished work stays on record for the HOD. The campus admin can still take down abuse.
      hide: manages && (open || isCampusAdmin(viewer)),
      move: isCampusAdmin(viewer) && open,
      cancel: summary.isMine && issue.status === 'pending',
      confirm: summary.needsCheck,
      reopen: summary.needsCheck,
    },
  }
}
