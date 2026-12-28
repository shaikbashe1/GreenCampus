import { useCallback, useState } from 'react'
import { fieldsFor, problemWith } from './rules.js'

const CODES = ['rollNo', 'regNo']

// Values and problems for the details step, shared by sign-up and by a rejected person's correction form.
export function useApplicantForm({ role, initial = {}, withPassword = false }) {
  const [names] = useState(() => fieldsFor(role, withPassword))
  const [values, setValues] = useState(() => Object.fromEntries(names.map((name) => [name, initial[name] ?? ''])))
  const [errors, setErrors] = useState({})

  const bind = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event) => {
      const { value } = event.target
      setValues((current) => ({ ...current, [name]: value }))
      // Once a problem is showing, clear it as soon as it is fixed.
      setErrors((current) => (current[name] ? { ...current, [name]: problemWith(name, value) } : current))
    },
    onBlur: () => {
      const value = CODES.includes(name) ? values[name].trim().toUpperCase() : values[name]
      if (value !== values[name]) setValues((current) => ({ ...current, [name]: value }))
      // An untouched box is not a mistake yet. Continue checks those.
      if (value.trim()) setErrors((current) => ({ ...current, [name]: problemWith(name, value) }))
    },
  })

  const problems = () =>
    Object.fromEntries(names.map((name) => [name, problemWith(name, values[name])]).filter(([, problem]) => problem))

  const validate = () => {
    const found = problems()
    setErrors(found)
    return Object.keys(found).length === 0
  }

  // Keeps only the messages that belong to this step. Returns true when there were any.
  const takeServerErrors = useCallback(
    (fields = {}) => {
      const mine = Object.fromEntries(Object.entries(fields).filter(([name]) => names.includes(name)))
      if (Object.keys(mine).length === 0) return false
      setErrors(mine)
      return true
    },
    [names],
  )

  const cleaned = () =>
    Object.fromEntries(
      names.map((name) => {
        if (name === 'password') return [name, values[name]]
        if (name === 'mobile') return [name, values[name].replace(/[\s-]/g, '')]
        return [name, values[name].trim()]
      }),
    )

  return { bind, validate, takeServerErrors, cleaned, isComplete: () => Object.keys(problems()).length === 0 }
}
