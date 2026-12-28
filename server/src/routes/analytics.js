import { Router } from 'express'
import { requireActive, requireStaff } from '../middleware/auth.js'
import { TREND_RANGES, getDashboard } from '../services/dashboard.js'
import { getInsights } from '../services/insights.js'
import { getLeaderboard } from '../services/leaderboard.js'

const router = Router()

router.get('/dashboard', requireActive, async (req, res) => {
  const days = Number(req.query.days)
  res.json(await getDashboard(req.user, { days: TREND_RANGES.includes(days) ? days : 30 }))
})

router.get('/leaderboard', requireActive, async (req, res) => {
  res.json(await getLeaderboard(req.user))
})

router.get('/insights', requireStaff, async (req, res) => {
  res.json({ items: await getInsights(req.user) })
})

export default router
