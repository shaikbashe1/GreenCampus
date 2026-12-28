import mongoose from 'mongoose'
import { ACCOUNT_STATUSES, ROLES } from '../lib/constants.js'

const { Schema } = mongoose

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    collegeEmail: { type: String, lowercase: true, trim: true },
    mobile: { type: String, trim: true },
    // Missing until an HOD sets a password from the emailed link.
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ROLES, required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    rollNo: { type: String, uppercase: true, trim: true },
    regNo: { type: String, uppercase: true, trim: true },
    photo: String,
    accountStatus: { type: String, enum: ACCOUNT_STATUSES, required: true, default: 'pending_approval' },
    rejectReason: String,
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: Date,

    mustChangePassword: { type: Boolean, default: false },
    // Raised to end every open session, for example after a password change.
    sessionVersion: { type: Number, default: 0 },
    failedLogins: { type: Number, default: 0 },
    lockedUntil: Date,
    passwordToken: {
      type: new Schema({ hash: String, expiresAt: Date }, { _id: false }),
      select: false,
    },
    loginCode: {
      type: new Schema({ hash: String, expiresAt: Date }, { _id: false }),
      select: false,
    },
    isSample: { type: Boolean, default: false },
  },
  { timestamps: true },
)

const uniqueWhenSet = (field) =>
  userSchema.index({ [field]: 1 }, { unique: true, partialFilterExpression: { [field]: { $type: 'string' } } })

userSchema.index({ email: 1 }, { unique: true })
uniqueWhenSet('collegeEmail')
uniqueWhenSet('mobile')
uniqueWhenSet('rollNo')
uniqueWhenSet('regNo')

// The database itself refuses a second campus admin and a second active HOD in one department.
userSchema.index(
  { role: 1 },
  { name: 'one_campus_admin', unique: true, partialFilterExpression: { role: 'campus_admin' } },
)
userSchema.index(
  { department: 1 },
  {
    name: 'one_active_hod_per_department',
    unique: true,
    partialFilterExpression: { role: 'hod', accountStatus: 'active' },
  },
)
userSchema.index({ accountStatus: 1, department: 1, role: 1 })
userSchema.index({ name: 1, _id: 1 })

export const User = mongoose.model('User', userSchema)
