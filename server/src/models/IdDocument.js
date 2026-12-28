import mongoose from 'mongoose'

const { Schema } = mongoose

// ID cards live only here. They never go to disk, Cloudinary or a public address.
const idDocumentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    image: { type: Buffer, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const IdDocument = mongoose.model('IdDocument', idDocumentSchema)
