// The same rules the server enforces in server/src/lib/validate.js, checked early to save a round trip.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const IDENTIFIER = /^[A-Z0-9/_-]+$/

const required = (label, max) => (value) => {
  const text = value.trim()
  if (!text) return `Enter ${label}.`
  return text.length > max ? `Keep this under ${max} characters.` : undefined
}
const email = (value) => {
  const text = value.trim()
  if (!text) return 'Enter an email address.'
  return EMAIL.test(text) ? undefined : 'Enter a full email address, like name@example.com.'
}
const identifier = (label) => (value) => {
  const text = value.trim().toUpperCase()
  if (text.length < 2) return `Enter ${label}.`
  if (text.length > 30) return 'Keep this under 30 characters.'
  return IDENTIFIER.test(text) ? undefined : 'Use only letters, numbers, hyphens and slashes.'
}

export const passwordProblem = (value, min = 8) => {
  if (!value) return 'Enter a password.'
  if (value.length < min) return `Use ${min} characters or more.`
  return new TextEncoder().encode(value).length > 72 ? 'Keep the password under 72 characters.' : undefined
}

const RULES = {
  name: required('a full name', 80),
  email,
  collegeEmail: (value) => (value.trim() ? email(value) : undefined),
  mobile: (value) =>
    /^\d{10}$/.test(value.replace(/[\s-]/g, ''))
      ? undefined
      : value.trim()
        ? 'Enter a 10-digit mobile number, without +91 or a leading 0.'
        : 'Enter a 10-digit mobile number.',
  rollNo: identifier('a roll number'),
  regNo: identifier('a faculty registration number'),
  department: (value) => (value ? undefined : 'Choose a department from the list.'),
  password: (value) => passwordProblem(value),
}

export const problemWith = (name, value) => RULES[name]?.(value ?? '')

const DETAILS = {
  student: ['name', 'email', 'collegeEmail', 'mobile', 'rollNo', 'department'],
  faculty: ['name', 'email', 'mobile', 'regNo', 'department'],
}
export const fieldsFor = (role, withPassword) => [...DETAILS[role], ...(withPassword ? ['password'] : [])]

// Moves focus to the first field with a problem, so nobody has to hunt for it.
export function focusFirstProblem(container) {
  const target = container?.querySelector('[aria-invalid="true"], [data-invalid="true"] button')
  target?.focus()
  target?.scrollIntoView({ block: 'center' })
}
