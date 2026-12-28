import mongoose from 'mongoose'

const { Schema } = mongoose

export const TASK_STATES = ['sent', 'accepted', 'started', 'submitted', 'approved', 'declined', 'cancelled']

const taskSchema = new Schema(
  {
    issue: { type: Schema.Types.ObjectId, ref: 'Issue', required: true },
    worker: { type: Schema.Types.ObjectId, ref: 'Worker', required: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: String,
    state: { type: String, enum: TASK_STATES, default: 'sent' },
    // open: the issue still has this task. busy: the worker is still occupied by it.
    open: { type: Boolean, default: true },
    busy: { type: Boolean, default: true },
    photos: { type: [String], default: [] },
    remark: String,
    declineReason: String,
    sendBackReason: String,
    acceptedAt: Date,
    startedAt: Date,
    submittedAt: Date,
    approvedAt: Date,
  },
  { timestamps: true },
)

// The database itself allows one open task per issue and one job at a time per worker.
taskSchema.index({ issue: 1 }, { name: 'one_open_task_per_issue', unique: true, partialFilterExpression: { open: true } })
taskSchema.index({ worker: 1 }, { name: 'one_job_per_worker', unique: true, partialFilterExpression: { busy: true } })
taskSchema.index({ issue: 1, createdAt: -1 })

export const Task = mongoose.model('Task', taskSchema)
