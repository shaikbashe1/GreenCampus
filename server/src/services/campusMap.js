import { Department, Issue, Location } from '../models/index.js'
import { departmentView } from './userView.js'

// Counts for the campus map. The landing page shows this without a login, so it holds numbers and place names only.
export async function getCampusMap({ now = new Date() } = {}) {
  const [rows, locations, departments] = await Promise.all([
    Issue.aggregate([
      { $match: { hidden: null } },
      {
        $group: {
          _id: { location: '$location', resolved: { $eq: ['$status', 'resolved'] } },
          count: { $sum: 1 },
          priority: { $sum: '$priority' },
          high: { $max: { $or: [{ $eq: ['$severity', 'high'] }, { $lt: ['$dueAt', now] }] } },
        },
      },
    ]),
    Location.find({}, 'department block active').lean(),
    Department.find().lean(),
  ])

  const departmentById = new Map(departments.map((department) => [String(department._id), department]))
  const locationById = new Map(locations.map((location) => [String(location._id), location]))
  const blocks = new Map()
  const blockFor = (location) => {
    const key = `${location.department}|${location.block}`
    if (!blocks.has(key)) {
      blocks.set(key, {
        department: departmentView(departmentById.get(String(location.department))),
        block: location.block,
        open: 0,
        priority: 0,
        high: false,
      })
    }
    return blocks.get(key)
  }

  for (const location of locations) if (location.active !== false) blockFor(location)

  const totals = { open: 0, resolved: 0 }
  for (const { _id, count, priority, high } of rows) {
    if (_id.resolved) {
      totals.resolved += count
      continue
    }
    totals.open += count
    // A place that was switched off still shows while it has open issues, so the tiles add up to the total.
    const location = locationById.get(String(_id.location))
    if (!location) continue
    const block = blockFor(location)
    block.open += count
    block.priority += priority
    block.high ||= high
  }

  return {
    blocks: [...blocks.values()]
      .filter((block) => block.department)
      .sort(
        (a, b) =>
          Number(a.department.isCommonArea) - Number(b.department.isCommonArea) ||
          a.department.code.localeCompare(b.department.code) ||
          a.block.localeCompare(b.block),
      ),
    totals,
  }
}
