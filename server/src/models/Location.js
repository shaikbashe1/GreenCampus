import mongoose from 'mongoose'

const { Schema } = mongoose

const locationSchema = new Schema(
  {
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    // The block is the tile on the campus map, for example "IT Block" or "Library".
    block: { type: String, required: true, trim: true },
    floor: { type: String, required: true, trim: true },
    // Room or spot, for example "Lab 2" or "Corridor".
    name: { type: String, required: true, trim: true },
    // A place with past issues is switched off instead of deleted, so history keeps its name.
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
)

locationSchema.index({ department: 1, block: 1, floor: 1, name: 1 }, { unique: true })

export const Location = mongoose.model('Location', locationSchema)
