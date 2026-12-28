import { Router } from 'express'
import { forbidden, notFound } from '../lib/errors.js'
import { requireId } from '../lib/validate.js'
import { requireActive, requireAuth } from '../middleware/auth.js'
import { IdDocument, User } from '../models/index.js'
import { canManageDepartment, isCampusAdmin, isHod, isReporterRole } from '../services/access.js'

const router = Router()
const NO_ACCESS = 'You cannot open this ID card.'

// The only way to see an ID card. The owner may still be waiting for approval, so they pass with a plain login.
router.get('/:userId', requireAuth, async (req, res) => {
  const { user } = req
  const isOwner = String(user._id) === req.params.userId
  if (!isOwner) {
    requireActive(req, res, () => {})
    if (!isCampusAdmin(user) && !isHod(user)) throw forbidden(NO_ACCESS)
  }
  if (isHod(user) && !isOwner) {
    const owner = await User.findById(requireId(req.params.userId)).select('role department')
    if (!owner || !isReporterRole(owner) || !canManageDepartment(user, owner.department)) throw forbidden(NO_ACCESS)
  }
  const card = await IdDocument.findOne({ user: requireId(req.params.userId) })
  if (!card) throw notFound('There is no ID card stored for this account.')
  res.set({
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline; filename="id-card.jpg"',
  })
  res.send(Buffer.from(card.image))
})

export default router
