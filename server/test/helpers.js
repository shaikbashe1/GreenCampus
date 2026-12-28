import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import sharp from 'sharp'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { connectDb } from '../src/db.js'
import { Department, Location, User } from '../src/models/index.js'

export const PASSWORD = 'sample-pass-123'
let passwordHash
let counter = 0

// Call in beforeAll. Gives this file its own empty database.
export async function startTestApp() {
  const url = new URL(process.env.TEST_MONGO_URI)
  url.pathname = `/gc_${randomUUID().slice(0, 8)}`
  await connectDb({ uri: url.toString() })
  passwordHash ??= await bcrypt.hash(PASSWORD, 4)
  return createApp()
}

// Call in afterAll.
export async function stopTestApp() {
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
}

// A small real image, clearly marked. Every ID card used in tests is made up like this.
export const sampleImage = (label = 'SAMPLE') =>
  sharp({ create: { width: 320, height: 200, channels: 3, background: '#e8efe6' } })
    .composite([{ input: Buffer.from(`<svg width="320" height="200"><text x="20" y="110" font-size="40">${label}</text></svg>`) }])
    .jpeg()
    .toBuffer()

export const makeDepartment = (code, extra = {}) => Department.create({ name: `${code} department`, code, ...extra })

export const makeLocation = (department, extra = {}) =>
  Location.create({ department: department._id, block: `${department.code} Block`, floor: '2nd floor', name: 'Lab 2', ...extra })

// Creates an account directly in the database, approved unless told otherwise.
export async function makeUser(role, department, extra = {}) {
  counter += 1
  const user = await User.create({
    name: `${role} ${counter}`,
    email: `${role}${counter}@example.com`,
    mobile: String(9000000000 + counter),
    role,
    department: department?._id,
    accountStatus: 'active',
    passwordHash,
    ...(role === 'student' ? { rollNo: `ROLL${counter}` } : {}),
    ...(role === 'faculty' || role === 'hod' ? { regNo: `REG${counter}` } : {}),
    ...extra,
  })
  if (role === 'hod' && department && user.accountStatus === 'active') {
    await Department.updateOne({ _id: department._id }, { $set: { hod: user._id } })
  }
  return user
}

// Returns a supertest agent that keeps the login cookie.
export async function loginAs(app, user, password = PASSWORD) {
  const agent = request.agent(app)
  const response = await agent.post('/api/auth/login').send({ email: user.email, password })
  if (response.status !== 200) throw new Error(`Login failed for ${user.email}: ${JSON.stringify(response.body)}`)
  return agent
}
