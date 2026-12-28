import mongoose from 'mongoose'

const { Schema } = mongoose

const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    issue: { type: Schema.Types.ObjectId, ref: 'Issue' },
    text: { type: String, required: true },
    // Path inside the app that opens when the notification is tapped.
    link: { type: String, required: true },
    readAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

notificationSchema.index({ user: 1, createdAt: -1, _id: -1 })
notificationSchema.index({ user: 1, readAt: 1 })

export const Notification = mongoose.model('Notification', notificationSchema)
