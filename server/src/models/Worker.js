import mongoose from 'mongoose'

export const TRADES = ['plumber', 'electrician', 'cleaner', 'gardener', 'general']
export const TRADE_FOR_CATEGORY = { water: 'plumber', electricity: 'electrician', waste: 'cleaner', green: 'gardener', other: 'general' }

// A plumber, electrician and so on. They have no login: each task reaches them as a private link.
const workerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    phone: { type: String, trim: true },
    trade: { type: String, enum: TRADES, required: true },
    available: { type: Boolean, default: true },
  },
  { timestamps: true },
)

export const Worker = mongoose.model('Worker', workerSchema)
