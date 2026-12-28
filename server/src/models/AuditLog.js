import mongoose from 'mongoose'

const { Schema } = mongoose

const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    // Copied so the entry still reads correctly if the account changes later.
    actorName: String,
    action: { type: String, required: true },
    // Plain sentence describing what was affected, for example "Ravi Kumar (CSE student)".
    target: { type: String, required: true },
    note: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

auditLogSchema.index({ createdAt: -1, _id: -1 })

export const AuditLog = mongoose.model('AuditLog', auditLogSchema)
