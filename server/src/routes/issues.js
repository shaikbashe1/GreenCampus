import { Router } from 'express'
import { CATEGORIES, STATUSES } from '../lib/constants.js'
import { objectId, parse, z } from '../lib/validate.js'
import { requireActive, requireReporter, requireStaff } from '../middleware/auth.js'
import { reportLimiter } from '../middleware/limits.js'
import { uploadFields } from '../middleware/upload.js'
import { Issue } from '../models/index.js'
import { writeIssuesCsv } from '../services/issueCsv.js'
import { buildIssueFilter, pagingFrom, scopeFor, sortFor } from '../services/issueFilters.js'
import {
  addRemark,
  cancelIssue,
  confirmFix,
  findIssue,
  hideIssue,
  moveIssue,
  reopenIssue,
  reportIssue,
  resolveIssue,
  setCategory,
  startWork,
  supportIssue,
  verifyIssue,
} from '../services/issueService.js'
import { SUMMARY_POPULATE, detailView, summaryView } from '../services/issueView.js'

const router = Router()

async function pageOfIssues(filter, sort, query, viewer) {
  const { page: asked, limit } = pagingFrom(query)
  const total = await Issue.countDocuments(filter)
  const pages = Math.max(1, Math.ceil(total / limit))
  // Finishing the last issue on the last page would otherwise leave the HOD looking at an empty one.
  const page = Math.min(asked, pages)
  const issues = await Issue.find(filter)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit)
    .select('-history -afterPhotos')
    .populate(SUMMARY_POPULATE)
    .lean()
  return { items: issues.map((issue) => summaryView(issue, viewer)), page, pages, total }
}

router.get('/', requireActive, async (req, res) => {
  const filter = await buildIssueFilter(req.query, req.user)
  res.json(await pageOfIssues(filter, sortFor(req.query, req.user), req.query, req.user))
})

router.get('/mine', requireActive, async (req, res) => {
  const filter = { ...scopeFor(req.user), reporter: req.user._id }
  const [list, groups] = await Promise.all([
    pageOfIssues(filter, { createdAt: -1, _id: -1 }, req.query, req.user),
    Issue.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
  ])
  const counts = { total: 0 }
  for (const status of STATUSES) {
    counts[status] = groups.find((group) => group._id === status)?.count ?? 0
    counts.total += counts[status]
  }
  res.json({ ...list, counts })
})

const similarSchema = z.object({
  location: objectId('Choose a place first.'),
  category: z.enum(CATEGORIES, { error: 'Choose a category first.' }),
})

router.get('/similar', requireActive, async (req, res) => {
  const { location, category } = parse(similarSchema, req.query)
  const issues = await Issue.find({ ...scopeFor(req.user), location, category, status: { $ne: 'resolved' } })
    .sort({ priority: -1, createdAt: 1, _id: 1 })
    .limit(5)
    .select('-history -afterPhotos')
    .populate(SUMMARY_POPULATE)
    .lean()
  res.json({ items: issues.map((issue) => summaryView(issue, req.user)) })
})

router.get('/export.csv', requireStaff, async (req, res, next) => {
  const filter = await buildIssueFilter(req.query, req.user)
  try {
    await writeIssuesCsv(res, filter, sortFor(req.query, req.user), req.user)
  } catch (error) {
    if (!res.headersSent) return next(error)
    // Cut the download off, so a broken file is never mistaken for a complete one.
    console.error('[issues] CSV export stopped early', error)
    res.destroy()
  }
})

router.post('/', requireReporter, reportLimiter, uploadFields({ photos: 3 }), async (req, res) => {
  const { issue, notified } = await reportIssue(req.user, req.body, req.files.photos)
  res.status(201).json({ issue: detailView(issue, req.user), notified })
})

router.get('/:id', requireActive, async (req, res) => {
  res.json({ issue: detailView(await findIssue(req.params.id, req.user), req.user) })
})

// Every change below answers with the updated issue as this person sees it.
const respond = (work) => async (req, res) => {
  const issue = await work(req)
  res.json({ issue: detailView(issue, req.user) })
}

router.post('/:id/support', requireActive, respond((req) => supportIssue(req.params.id, req.user)))
router.post('/:id/verify', requireActive, respond((req) => verifyIssue(req.params.id, req.user)))

router.post('/:id/start', requireStaff, respond((req) => startWork(req.params.id, req.user)))
router.post(
  '/:id/resolve',
  requireStaff,
  uploadFields({ photo: 1 }),
  respond((req) => resolveIssue(req.params.id, req.user, req.body, req.files.photo)),
)
router.patch('/:id', requireStaff, respond((req) => setCategory(req.params.id, req.user, req.body)))
router.post('/:id/remarks', requireStaff, respond((req) => addRemark(req.params.id, req.user, req.body)))
router.post('/:id/move', requireStaff, respond((req) => moveIssue(req.params.id, req.user, req.body)))
router.post('/:id/hide', requireStaff, async (req, res) => {
  await hideIssue(req.params.id, req.user, req.body)
  res.json({ ok: true })
})

router.post('/:id/cancel', requireActive, async (req, res) => {
  await cancelIssue(req.params.id, req.user)
  res.json({ ok: true })
})

router.post('/:id/confirm', requireActive, respond((req) => confirmFix(req.params.id, req.user, req.body)))
router.post(
  '/:id/reopen',
  requireActive,
  uploadFields({ photo: 1 }),
  respond((req) => reopenIssue(req.params.id, req.user, req.body, req.files.photo)),
)

export default router
