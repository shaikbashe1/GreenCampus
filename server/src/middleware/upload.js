import multer from 'multer'
import { badRequest } from '../lib/errors.js'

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
      if (error) return next(error)
      req.files ??= {}
      for (const name of Object.keys(spec)) req.files[name] ??= []
      return next()
    })
}
