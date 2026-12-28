// The client keeps matching labels in client/src/lib/constants.js. Change both together.
export const ROLES = ['student', 'faculty', 'hod', 'campus_admin']
export const ACCOUNT_STATUSES = ['pending_approval', 'active', 'rejected', 'deactivated']

export const CATEGORIES = ['water', 'electricity', 'waste', 'green', 'other']
export const CATEGORY_LABELS = {
  water: 'Water leakage',
  electricity: 'Electricity wastage',
  waste: 'Waste management',
  green: 'Green space',
  other: 'Other environmental',
}
// Sustainable Development Goal each category contributes to.
export const CATEGORY_SDG = { water: 6, electricity: 7, waste: 12, green: 11, other: 13 }

export const SEVERITIES = ['low', 'medium', 'high']
export const SEVERITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High' }
export const SEVERITY_POINTS = { low: 0, medium: 2, high: 5 }

export const STATUSES = ['pending', 'in_progress', 'resolved']
export const STATUS_LABELS = { pending: 'Pending', in_progress: 'In Progress', resolved: 'Resolved' }

export const SUPPORT_POINTS = 1
export const VERIFY_POINTS = 3

// Every value allowed in issue.history[].action.
export const HISTORY_ACTIONS = [
  'reported',
  'supported',
  'verified',
  'category_changed',
  'remark',
  'started',
  'resolved',
  'confirmed',
  'reopened',
  'moved',
  'escalated',
  'hidden',
  'assigned',
  'declined',
  'work_submitted',
  'sent_back',
]

export const BADGES = [
  { key: 'green_starter', name: 'Green Starter', threshold: 1 },
  { key: 'eco_warrior', name: 'Eco Warrior', threshold: 5 },
  { key: 'sustainability_champion', name: 'Sustainability Champion', threshold: 10 },
]
