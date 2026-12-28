import mongoose from 'mongoose'
import {
  CATEGORIES,
  HISTORY_ACTIONS,
  ROLES,
  SEVERITIES,
  SEVERITY_POINTS,
  STATUSES,
  SUPPORT_POINTS,
  VERIFY_POINTS,
} from '../lib/constants.js'

const { Schema } = mongoose
const userRef = { type: Schema.Types.ObjectId, ref: 'User' }

const historySchema = new Schema({
  // Empty for things the system did, such as escalating an overdue issue.
  actor: userRef,
  actorRole: { type: String, enum: ROLES },
  action: { type: String, enum: HISTORY_ACTIONS, required: true },
  note: String,
  photo: String,
  at: { type: Date, default: Date.now },
})

const issueSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    reporter: { ...userRef, required: true },
    // The department where the problem is, not the reporter's department.
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    location: { type: Schema.Types.ObjectId, ref: 'Location', required: true },
    exactSpot: String,
    category: { type: String, enum: CATEGORIES, required: true },
    severity: { type: String, enum: SEVERITIES, required: true },
    description: { type: String, required: true, trim: true },
    beforePhotos: { type: [String], required: true },
    // Newest fix last. A reopened issue can have more than one.
    afterPhotos: { type: [String], default: [] },
    status: { type: String, enum: STATUSES, required: true, default: 'pending' },
    supporters: { type: [userRef], default: [] },
    verifiers: { type: [userRef], default: [] },
    priority: { type: Number, required: true, default: 0 },
    reopenCount: { type: Number, default: 0 },
    dueAt: { type: Date, required: true },
    escalatedAt: Date,
    resolvedBy: userRef,
    resolvedAt: Date,
    rating: {
      type: new Schema(
        { stars: { type: Number, min: 1, max: 5, required: true }, comment: String, at: { type: Date, default: Date.now } },
        { _id: false },
      ),
      default: undefined,
    },
    // Set for duplicates and spam. Hidden issues are left out of every list and count.
    hidden: {
      type: new Schema(
        {
          by: userRef,
          kind: { type: String, enum: ['duplicate', 'spam', 'cancelled'], required: true },
          reason: { type: String, required: true },
          at: { type: Date, default: Date.now },
        },
        { _id: false },
      ),
      default: null,
    },
    history: { type: [historySchema], default: [] },
    isSample: { type: Boolean, default: false },
  },
  { timestamps: true },
)

// The queue, for the campus and for one department. Lists always end their sort with _id, so the indexes do too:
// without it MongoDB would load every match and sort it in memory.
issueSchema.index({ hidden: 1, status: 1, priority: -1, createdAt: 1, _id: 1 })
issueSchema.index({ department: 1, hidden: 1, status: 1, priority: -1, createdAt: 1, _id: 1 })
// Newest or oldest first.
issueSchema.index({ hidden: 1, createdAt: -1, _id: -1 })
issueSchema.index({ location: 1, category: 1, status: 1 })
issueSchema.index({ reporter: 1, createdAt: -1, _id: -1 })
// The overdue check and recent repairs. Old finished work is never read for either.
issueSchema.index({ status: 1, dueAt: 1, escalatedAt: 1 })
issueSchema.index({ status: 1, resolvedAt: 1 })

export const Issue = mongoose.model('Issue', issueSchema)

export const computePriority = ({ supporters = [], verifiers = [], severity }) =>
  supporters.length * SUPPORT_POINTS + verifiers.length * VERIFY_POINTS + SEVERITY_POINTS[severity]

// The same formula as an update stage, so two people tapping at once cannot lose a point.
export const recomputePriorityStage = {
  $set: {
    priority: {
      $add: [
        { $multiply: [{ $size: '$supporters' }, SUPPORT_POINTS] },
        { $multiply: [{ $size: '$verifiers' }, VERIFY_POINTS] },
        {
          $switch: {
            branches: SEVERITIES.map((severity) => ({
              case: { $eq: ['$severity', severity] },
              then: SEVERITY_POINTS[severity],
            })),
            default: 0,
          },
        },
      ],
    },
  },
}
