import { badRequest, conflict } from '../lib/errors.js'
import { email, identifier, mobile, objectId, optionalEmail, parse, password, text, z } from '../lib/validate.js'
import { Department, User } from '../models/index.js'

const shared = {
  name: text('a full name', 80),
  email,
  mobile,
  department: objectId('Choose a department from the list.'),
}
const studentDetails = { ...shared, collegeEmail: optionalEmail, rollNo: identifier('a roll number') }
const facultyDetails = { ...shared, regNo: identifier('a faculty registration number') }

// Unknown fields such as "role" are dropped, so nobody can choose their own role.
export const signUpSchemas = {
  student: z.object({ ...studentDetails, password: password(8) }),
  faculty: z.object({ ...facultyDetails, password: password(8) }),
}
export const applicationSchemas = { student: z.object(studentDetails), faculty: z.object(facultyDetails) }

const { department: _department, ...hodDetails } = facultyDetails
export const isYes = z.preprocess((value) => value === true || value === 'true', z.boolean())
export const hodSchema = z.object({ ...hodDetails, replace: isYes })

// Reports missing photos together with the other mistakes, so the person fixes everything in one go.
export function parseForm(schema, body, fileErrors = {}) {
  let data
  let fields = {}
  try {
    data = parse(schema, body)
  } catch (error) {
    if (!error.fields) throw error
    fields = error.fields
  }
  const problems = { ...fields, ...fileErrors }
  if (Object.keys(problems).length) throw badRequest('Check the highlighted fields and try again.', problems)
  // One address typed in both boxes is the same address, not a second one.
  if (data.collegeEmail && data.collegeEmail === data.email) data.collegeEmail = undefined
  return data
}

export async function requireSignUpDepartment(id) {
  const department = await Department.findOne({ _id: id, isCommonArea: false })
  if (!department) {
    const message = 'Choose a department from the list.'
    throw badRequest(message, { department: message })
  }
  return department
}

const TAKEN = {
  email: 'This email already has an account.',
  collegeEmail: 'This college email already has an account.',
  mobile: 'This mobile number already has an account.',
  rollNo: 'This roll number already has an account.',
  regNo: 'This registration number already has an account.',
}

// Either email can be used to log in, so each one is checked against both kinds.
export async function refuseDuplicates(form, { exceptId, advice = '' } = {}) {
  const emails = [form.email, form.collegeEmail].filter(Boolean)
  const others = ['mobile', 'rollNo', 'regNo'].filter((key) => form[key]).map((key) => ({ [key]: form[key] }))
  const matches = await User.find({
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
    $or: [{ email: { $in: emails } }, { collegeEmail: { $in: emails } }, ...others],
  }).select('email collegeEmail mobile rollNo regNo')

  const fields = {}
  const flag = (key) => {
    fields[key] = `${TAKEN[key]}${advice ? ` ${advice}` : ''}`
  }
  for (const match of matches) {
    const taken = [match.email, match.collegeEmail].filter(Boolean)
    if (taken.includes(form.email)) flag('email')
    if (form.collegeEmail && taken.includes(form.collegeEmail)) flag('collegeEmail')
    for (const key of ['mobile', 'rollNo', 'regNo']) {
      if (form[key] && match[key] === form[key]) flag(key)
    }
  }
  const messages = Object.values(fields)
  if (messages.length === 0) return
  throw conflict(messages.length === 1 ? messages[0] : 'Some of these details already have an account.', fields)
}

// ---- Lists ----

const blankToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value)
export const optionalChoice = (values) =>
  z.preprocess(blankToUndefined, z.enum(values, { error: 'Choose an option from the list.' }).optional())
export const optionalId = z.preprocess(blankToUndefined, objectId().optional())

const wholeNumber = (fallback, max) =>
  z.any().optional().transform((value) => {
    const number = Number.parseInt(value, 10)
    return Number.isFinite(number) && number >= 1 ? Math.min(number, max) : fallback
  })
export const paging = { page: wholeNumber(1, 100_000), limit: wholeNumber(20, 100) }

// A page past the end gives the last page, so approving everyone on it never leaves an empty screen.
export async function paged(model, filter, { page: asked, limit, sort, populate, select }) {
  const total = await model.countDocuments(filter)
  const pages = Math.max(1, Math.ceil(total / limit))
  const page = Math.min(asked, pages)
  const query = model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit)
  if (populate) query.populate(populate)
  if (select) query.select(select)
  return { docs: await query, page, pages, total }
}

// Matches the typed text anywhere, treating it as plain text and never as a pattern.
export const searchIn = (keys, q) => {
  // MongoDB refuses a pattern that holds a null byte, so control characters are dropped.
  q = q?.replace(/\p{Cc}/gu, ' ').trim()
  if (!q) return {}
  const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
  return { $or: keys.map((key) => ({ [key]: pattern })) }
}
