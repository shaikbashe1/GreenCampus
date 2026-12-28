import mongoose from 'mongoose'

const { Schema } = mongoose

const departmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    // Library, canteen, hostels and grounds. No HOD: the campus admin owns these.
    isCommonArea: { type: Boolean, default: false },
    hod: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
)

export const Department = mongoose.model('Department', departmentSchema)
