import { Router } from 'express'
import { objectId, parse, z } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { Notification, User } from '../models/index.js'
import { isCampusAdmin, isStaff } from '../services/access.js'

const router = Router()

const unreadCount = (user) => Notification.countDocuments({ user: user._id, readAt: null })

// How many sign-ups are waiting for this person. Empty for students and faculty.
async function pendingApprovals(user) {
  if (!isStaff(user) || user.accountStatus !== 'active') return null
  return User.countDocuments({
    accountStatus: 'pending_approval',
    role: { $in: ['student', 'faculty'] },
    ...(isCampusAdmin(user) ? {} : { department: user.department?._id ?? null }),
  })
}

// Open to anyone signed in, so a person who was just approved or rejected can read about it.
router.get('/', requireAuth, async (req, res) => {
  const [items, unread, pending] = await Promise.all([
    Notification.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 }).limit(40).lean(),
    unreadCount(req.user),
    pendingApprovals(req.user),
  ])
  res.json({
    items: items.map((item) => ({
      id: String(item._id),
      text: item.text,
      link: item.link,
      issueId: item.issue ? String(item.issue) : null,
      createdAt: item.createdAt,
      readAt: item.readAt ?? null,
    })),
    unread,
    pendingApprovals: pending,
  })
})

const readSchema = z.object({
  ids: z.array(objectId('That notification no longer exists.'), { error: 'Send a list of notifications.' }).max(100).optional(),
})

router.post('/read', requireAuth, async (req, res) => {
  const { ids } = parse(readSchema, req.body)
  await Notification.updateMany(
    { user: req.user._id, readAt: null, ...(ids ? { _id: { $in: ids } } : {}) },
    { $set: { readAt: new Date() } },
  )
  res.json({ unread: await unreadCount(req.user) })
})

export default router
