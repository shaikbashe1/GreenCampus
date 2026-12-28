import mongoose from 'mongoose'

// Issue and profile photos, for hosts whose disk cannot be written, such as Vercel. ID cards are kept elsewhere.
const photoSchema = new mongoose.Schema(
  { _id: String, data: { type: Buffer, required: true } },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const Photo = mongoose.model('Photo', photoSchema)
