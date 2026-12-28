import { isValidObjectId } from 'mongoose'
import { z } from 'zod'
import { badRequest, notFound } from './errors.js'

// Parses input with a zod schema and turns failures into one message per field.
export function parse(schema, input) {
  const result = schema.safeParse(input ?? {})
  if (result.success) return result.data
  const fields = {}
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || 'form'
    // zod's own wording, such as "expected string, received array", means nothing to the person reading it.
    fields[key] ??= issue.message.startsWith('Invalid input') ? 'Check this and try again.' : issue.message
  }
  throw badRequest('Check the highlighted fields and try again.', fields)
}

export function requireId(value, message) {
  if (typeof value !== 'string' || !isValidObjectId(value)) throw notFound(message)
  return value
}

const blankToUndefined = (value) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

// Null bytes and other invisible control characters have no place in a name or description. Line breaks stay.
const withoutControls = (value) => value.replace(/[^\P{Cc}\n\t]/gu, '').trim()

export const text = (label, max = 120) =>
  z
    .string({ error: `Enter ${label}.` })
    .transform(withoutControls)
    .pipe(z.string().min(1, `Enter ${label}.`).max(max, `Keep this under ${max} characters.`))

export const optionalText = (max = 500) =>
  z.preprocess(
    blankToUndefined,
    z
      .string({ error: 'Enter plain text.' })
      .transform(withoutControls)
      .pipe(z.string().max(max, `Keep this under ${max} characters.`))
      .optional(),
  )

export const email = z
  .string({ error: 'Enter an email address.' })
  .trim()
  .toLowerCase()
  .max(200, 'Keep this under 200 characters.')
  .pipe(z.email('Enter a full email address, like name@example.com.'))

export const optionalEmail = z.preprocess(blankToUndefined, email.optional())

export const mobile = z
  .string({ error: 'Enter a 10-digit mobile number.' })
  .transform((value) => value.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^\d{10}$/, 'Enter a 10-digit mobile number, without +91 or a leading 0.'))

export const identifier = (label) =>
  z
    .string({ error: `Enter ${label}.` })
    .trim()
    .toUpperCase()
    .min(2, `Enter ${label}.`)
    .max(30, 'Keep this under 30 characters.')
    .regex(/^[A-Z0-9/_-]+$/, 'Use only letters, numbers, hyphens and slashes.')

export const password = (min = 8) =>
  z
    .string({ error: 'Enter a password.' })
    .min(min, `Use ${min} characters or more.`)
    // bcrypt ignores everything after 72 bytes, so refuse rather than silently cut it.
    .refine((value) => Buffer.byteLength(value) <= 72, 'Keep the password under 72 characters.')

export const objectId = (message = 'Choose an option from the list.') =>
  z.string({ error: message }).refine((value) => isValidObjectId(value), message)

export { z }
