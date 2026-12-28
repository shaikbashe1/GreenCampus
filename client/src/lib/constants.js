// Matches server/src/lib/constants.js. Change both together.
import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Clock,
  Droplets,
  Trash2,
  Trees,
  TriangleAlert,
  Wrench,
  Zap,
} from 'lucide-react'

export const CATEGORIES = [
  { value: 'water', label: 'Water leakage', short: 'Water', icon: Droplets, sdg: 6 },
  { value: 'electricity', label: 'Electricity wastage', short: 'Electricity', icon: Zap, sdg: 7 },
  { value: 'waste', label: 'Waste management', short: 'Waste', icon: Trash2, sdg: 12 },
  { value: 'green', label: 'Green space', short: 'Green space', icon: Trees, sdg: 11 },
  { value: 'other', label: 'Other environmental', short: 'Other', icon: CircleHelp, sdg: 13 },
]
export const categoryOf = (value) => CATEGORIES.find((item) => item.value === value) ?? CATEGORIES[4]

export const STATUSES = [
  { value: 'pending', label: 'Pending', icon: Clock, tone: 'bg-pending-tint text-pending' },
  { value: 'in_progress', label: 'In Progress', icon: Wrench, tone: 'bg-progress-tint text-progress' },
  { value: 'resolved', label: 'Resolved', icon: CircleCheck, tone: 'bg-resolved-tint text-resolved' },
]
export const statusOf = (value) => STATUSES.find((item) => item.value === value) ?? STATUSES[0]

export const SEVERITIES = [
  { value: 'low', label: 'Low', hint: 'Can wait a few days', icon: CircleAlert },
  { value: 'medium', label: 'Medium', hint: 'Needs attention soon', icon: CircleAlert },
  { value: 'high', label: 'High', hint: 'Dangerous or getting worse fast', icon: TriangleAlert },
]
export const severityOf = (value) => SEVERITIES.find((item) => item.value === value) ?? SEVERITIES[0]

export const ROLE_LABELS = {
  student: 'Student',
  faculty: 'Faculty',
  hod: 'HOD',
  campus_admin: 'Campus admin',
}

export const SDG_NAMES = {
  6: 'Clean Water and Sanitation',
  7: 'Affordable and Clean Energy',
  11: 'Sustainable Cities and Communities',
  12: 'Responsible Consumption and Production',
  13: 'Climate Action',
}

export const isStaff = (user) => user?.role === 'hod' || user?.role === 'campus_admin'
export const isReporter = (user) => user?.role === 'student' || user?.role === 'faculty'
