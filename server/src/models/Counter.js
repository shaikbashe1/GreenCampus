import mongoose from 'mongoose'

const counterSchema = new mongoose.Schema({ _id: String, value: { type: Number, default: 0 } })

export const Counter = mongoose.model('Counter', counterSchema)

// Atomic, so two reports sent at the same moment never share a code. Inside a transaction, a report
// that fails afterwards gives its number back.
export async function nextIssueCode(session) {
  const counter = await Counter.findOneAndUpdate(
    { _id: 'issue' },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after', session },
  )
  return `GC-${String(counter.value).padStart(4, '0')}`
}
