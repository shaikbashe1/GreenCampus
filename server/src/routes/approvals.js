import { Router } from 'express'
import { HttpError } from '../lib/errors.js'
import { objectId, optionalText, parse, requireId, text, z } from '../lib/validate.js'
import { requireStaff } from '../middleware/auth.js'
import { IdDocument, User } from '../models/index.js'
import { isCampusAdmin } from '../services/access.js'
import { optionalChoice, optionalId, paged, paging, searchIn } from '../services/accountForms.js'
import { approveAccount, rejectAccount, reviewScope } from '../services/accountReview.js'
import { emitChanged } from '../services/realtime.js'
import { accountView } from '../services/userView.js'

const router = Router()
router.use(requireStaff)

const listSchema = z.object({
  status: optionalChoice(['pending_approval', 'active', 'rejected', 'deactivated']),
  role: optionalChoice(['student', 'faculty']),
  department: optionalId,
  q: optionalText(100),
  ...paging,
})

router.get('/', async (req, res) => {
  const { status = 'pending_approval', role, department, q, page, limit } = parse(listSchema, req.query)
  const scope = reviewScope(req.user)
  const filter = {
    ...scope,
    accountStatus: status,
    ...(role ? { role } : {}),
    // An HOD's own department is already fixed by the scope and cannot be swapped for another.
    ...(department && isCampusAdmin(req.user) ? { department } : {}),
    ...searchIn(['name', 'email', 'collegeEmail', 'mobile', 'rollNo', 'regNo'], q),
  }
  const [list, pendingCount] = await Promise.all([
    paged(User, filter, {
      page,
      limit,
      // People who have waited longest come first.
      sort: status === 'pending_approval' ? { createdAt: 1, _id: 1 } : { updatedAt: -1, _id: 1 },
      populate: 'department',
    }),
    User.countDocuments({ ...scope, accountStatus: 'pending_approval' }),
  ])
  const cards = await IdDocument.find({ user: { $in: list.docs.map((user) => user._id) } })
    // Only the owner, which the index holds, so no card image is read.
    .select({ user: 1, _id: 0 })
    .lean()
  const withCard = new Set(cards.map((card) => String(card.user)))
  res.json({
    items: list.docs.map((user) =>
      accountView(user, { hasIdCard: withCard.has(String(user._id)), departmentHasHod: Boolean(user.department?.hod) }),
    ),
    page: list.page,
    pages: list.pages,
    total: list.total,
    pendingCount,
  })
})

router.post('/bulk-approve', async (req, res) => {
  const { ids } = parse(
    z.object({ ids: z.array(objectId(), { error: 'Choose at least one person.' }).min(1, 'Choose at least one person.').max(200, 'Choose 200 people or fewer.') }),
    req.body,
  )
  let approved = 0
  let skipped = 0
  for (const id of new Set(ids)) {
    try {
      await approveAccount(req.user, id)
      approved += 1
    } catch (error) {
      // Already decided, or not in this reviewer's department. The rest still go through.
      if (!(error instanceof HttpError)) throw error
      skipped += 1
    }
  }
  if (approved) emitChanged('people')
  res.json({ approved, skipped })
})

router.post('/:id/approve', async (req, res) => {
  const user = await approveAccount(req.user, requireId(req.params.id, 'We could not find that application.'))
  emitChanged('people')
  res.json({ user: accountView(user) })
})

router.post('/:id/reject', async (req, res) => {
  const { reason } = parse(z.object({ reason: text('a reason, so they know what to correct', 300) }), req.body)
  const user = await rejectAccount(req.user, requireId(req.params.id, 'We could not find that application.'), reason)
  emitChanged('people')
  res.json({ user: accountView(user) })
})

export default router
