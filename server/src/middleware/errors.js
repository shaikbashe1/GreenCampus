import multer from 'multer'
import { config } from '../config.js'
import { HttpError } from '../lib/errors.js'

const DUPLICATE_MESSAGES = {
  email: 'This email already has an account. Log in instead.',
  collegeEmail: 'This college email already has an account. Log in instead.',
  mobile: 'This mobile number already has an account.',
  rollNo: 'This roll number already has an account.',
  regNo: 'This registration number already has an account.',
  code: 'This code is already in use.',
  name: 'This name is already in use.',
}

export function apiNotFound(req, res) {
  res.status(404).json({ error: { message: 'This address does not exist in the GreenCampus API.' } })
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({
      error: { message: error.message, fields: error.fields, code: error.code },
    })
  }
  if (error instanceof multer.MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? 'That photo is larger than 5 MB. Choose a smaller one.'
        : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Too many photos were sent. Remove some and try again.'
          : 'We could not read that upload. Try again.'
    return res.status(400).json({ error: { message, fields: error.field ? { [error.field]: message } : undefined } })
  }
  // Two requests raced past the friendly check and the unique index caught the second one.
  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern ?? {})[0]
    const message = DUPLICATE_MESSAGES[field] ?? 'This already exists.'
    return res.status(409).json({ error: { message, fields: DUPLICATE_MESSAGES[field] ? { [field]: message } : undefined } })
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'That is too much text to send at once.' } })
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'We could not read that request.' } })
  }
  // Broken addresses, unknown encodings and similar. The request is at fault, not the server.
  const status = error?.status ?? error?.statusCode
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: { message: 'We could not read that request. Check it and try again.' } })
  }
  if (!config.isTest) console.error(`[error] ${req.method} ${req.path}`, error)
  else if (process.env.DEBUG_ERRORS) console.error(error)
  return res.status(500).json({
    error: { message: 'Something went wrong on our side. Try again in a moment.' },
  })
}
