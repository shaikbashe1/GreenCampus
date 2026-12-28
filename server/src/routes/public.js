import { Router } from 'express'
import { config } from '../config.js'
import { Department } from '../models/index.js'
import { getCampusMap } from '../services/campusMap.js'
import { departmentView } from '../services/userView.js'

// Open to everyone, so nothing here may name a person or describe an issue.
const router = Router()

router.get('/options', async (req, res) => {
  const departments = await Department.find({ isCommonArea: false }).sort({ name: 1 }).lean()
  res.json({
    departments: departments.map(departmentView),
    securityPhone: config.securityPhone || null,
    twoFactor: config.admin.twoFactor,
  })
})

router.get('/map', async (req, res) => {
  res.json(await getCampusMap())
})

export default router
