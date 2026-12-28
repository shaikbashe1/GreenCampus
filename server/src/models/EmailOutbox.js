import mongoose from 'mongoose'

const { Schema } = mongoose

export const EMAIL_STATES = ['queued', 'sent', 'failed', 'not_sent']

const emailOutboxSchema = new Schema(
  {
    to: { type: String, required: true },
    subject: { type: String, required: true },
    html: { type: String, required: true },
    // queued: being sent. not_sent: SMTP is not set up, or the address is a test address.
    state: { type: String, enum: EMAIL_STATES, default: 'queued' },
    error: String,
    attempts: { type: Number, default: 0 },
    sentAt: Date,
    // The saved copy hides a login code, so it must not be sent again.
    sensitive: { type: Boolean, default: false },
    // Photos shown inside the email: { filename, url, cid }.
    attachments: {
      type: [new Schema({ filename: String, url: String, cid: String }, { _id: false })],
      default: [],
    },
  },
  { timestamps: true },
)

emailOutboxSchema.index({ createdAt: -1, _id: -1 })
emailOutboxSchema.index({ state: 1, createdAt: -1, _id: -1 })

export const EmailOutbox = mongoose.model('EmailOutbox', emailOutboxSchema, 'emailOutbox')
