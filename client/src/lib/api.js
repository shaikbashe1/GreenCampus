export class ApiError extends Error {
  constructor(status, message, { fields, code } = {}) {
    super(message)
    this.status = status
    this.fields = fields ?? {}
    this.code = code
  }
}

export function toQuery(params = {}) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue
    search.set(key, Array.isArray(value) ? value.join(',') : String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

// api('/issues', { query }) reads. api('/issues', { method: 'POST', body }) writes.
// A FormData body is sent as is, which is how photos go up. Anything else is sent as JSON.
export async function api(path, { method = 'GET', body, query, signal } = {}) {
  const isForm = body instanceof FormData
  let response
  try {
    response = await fetch(`/api${path}${toQuery(query)}`, {
      method,
      signal,
      credentials: 'same-origin',
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: body && !isForm ? JSON.stringify(body) : body,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError(0, 'We could not reach GreenCampus. Check your connection and try again.')
  }
  const data = await response.json().catch(() => null)
  if (response.ok) return data
  const problem = data?.error
  if (problem?.code === 'LOGIN_REQUIRED') window.dispatchEvent(new Event('gc:session-ended'))
  throw new ApiError(
    response.status,
    problem?.message ??
      (response.status >= 500
        ? 'GreenCampus is not answering right now. Try again in a moment.'
        : 'That did not work. Try again.'),
    problem ?? {},
  )
}

// Builds a FormData from plain values, skipping blanks. Arrays add one entry per item.
export function toFormData(values) {
  const form = new FormData()
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) value.forEach((item) => form.append(key, item))
    else form.append(key, value)
  }
  return form
}
