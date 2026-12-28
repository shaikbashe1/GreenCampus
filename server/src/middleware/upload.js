import multer from 'multer'
import { HttpError, badRequest } from '../lib/errors.js'

const MAX_BYTES = 5 * 1024 * 1024

// Files stay in memory until sharp has re-encoded them, so nothing unchecked touches the disk.
const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 4, fields: 30, fieldSize: 20 * 1024 },
  fileFilter: (req, file, done) => {
    if (file.mimetype.startsWith('image/')) return done(null, true)
    const message = 'Choose a photo. Other file types are not accepted.'
    return done(badRequest(message, { [file.fieldname]: message }))
  },
})

// uploadFields({ photos: 3 }) then read req.files.photos, always an array.
export const uploadFields = (spec) => {
  const handler = uploader.fields(Object.entries(spec).map(([name, maxCount]) => ({ name, maxCount })))
  return (req, res, next) =>
    handler(req, res, (error) => {
      if (error?.code === 'LIMIT_UNEXPECTED_FILE' && !Object.hasOwn(spec, error.field)) {
        return next(badRequest('That photo was sent in the wrong place. Reload the page and try again.'))
      }
      if (error instanceof multer.MulterError || error instanceof HttpError) return next(error)
      // The form itself was cut off or malformed, which the parser reports as a plain error.
      if (error) return next(badRequest('The upload did not arrive completely. Try sending it again.'))
      req.files ??= {}
      for (const name of Object.keys(spec)) req.files[name] ??= []
      return next()
    })
}
