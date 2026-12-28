import { Router } from 'express'
import { requireActive } from '../middleware/auth.js'
import { Department, Location } from '../models/index.js'
import { locationView } from '../services/locationView.js'
import { departmentView } from '../services/userView.js'

const router = Router()

// Natural order, so "Lab 2" comes before "Lab 10".
const compare = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare

// Everywhere a problem can be reported, for the report form and the filters.
router.get('/', requireActive, async (req, res) => {
  const [departments, locations] = await Promise.all([
    Department.find().lean(),
    Location.find({ active: { $ne: false } }).lean(),
  ])
  const places = Map.groupBy(locations, (location) => String(location.department))
  departments.sort((a, b) => Number(a.isCommonArea) - Number(b.isCommonArea) || compare(a.name, b.name))
  res.json({
    departments: departments.map((department) => ({
      ...departmentView(department),
      locations: (places.get(String(department._id)) ?? [])
        .sort((a, b) => compare(a.block, b.block) || compare(a.floor, b.floor) || compare(a.name, b.name))
        .map(locationView),
    })),
  })
})

export default router
