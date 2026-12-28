import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { config } from '../config.js'
import { HttpError, badRequest } from '../lib/errors.js'
import { IdDocument, Photo } from '../models/index.js'

// Small hosts have little memory, so decode one photo at a time and keep nothing cached.
sharp.concurrency(1)
sharp.cache(false)

const MAX_PIXELS = 60_000_000
// Real photos only. The label sent with a file proves nothing, and SVG is a document that can point elsewhere.
const PHOTO_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'heif', 'avif'])

const refuse = (message, field) => badRequest(message, field ? { [field]: message } : undefined)

// Decodes and re-encodes the upload. This proves it is a real image and drops all metadata, GPS included.
async function toJpeg(buffer, { size, field }) {
  try {
    const { format, width, height } = await sharp(buffer, { limitInputPixels: false }).metadata()
    if (!PHOTO_FORMATS.has(format)) throw new Error('not a photo')
    if (width * height > MAX_PIXELS) throw refuse('That photo has too many pixels. Choose a smaller one.', field)
    return await sharp(buffer, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer()
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw refuse('We could not read that photo. Use a JPG or PNG image.', field)
  }
}

const usesCloudinary = () =>
  Boolean(config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret)

async function uploadToCloudinary(jpeg) {
  const { cloudName, apiKey, apiSecret } = config.cloudinary
  const params = { folder: 'greencampus', timestamp: Math.floor(Date.now() / 1000) }
  const toSign = Object.entries(params).sort().map(([key, value]) => `${key}=${value}`).join('&')
  const body = new FormData()
  for (const [key, value] of Object.entries(params)) body.append(key, String(value))
  body.append('api_key', apiKey)
  body.append('signature', createHash('sha1').update(toSign + apiSecret).digest('hex'))
  body.append('file', new Blob([jpeg], { type: 'image/jpeg' }), 'photo.jpg')
  let response
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new HttpError(502, 'We could not save the photo. Check your connection and try again.')
  }
  if (!response.ok) {
    console.error(`[photos] Cloudinary refused the upload with status ${response.status}`)
    throw new HttpError(502, 'We could not save the photo. Try again in a moment.')
  }
  return (await response.json()).secure_url
}

async function store(jpeg) {
  if (usesCloudinary()) return uploadToCloudinary(jpeg)
  if (config.photosInDb) {
    const name = `${randomUUID()}.jpg`
    await Photo.create({ _id: name, data: jpeg })
    return `/uploads/${name}`
  }
  await mkdir(config.uploadDir, { recursive: true })
  const name = `${randomUUID()}.jpg`
  await writeFile(path.join(config.uploadDir, name), jpeg)
  return `/uploads/${name}`
}

// Saves an issue photo or profile photo and returns the address to show it from.
export const savePhoto = async (buffer, { size = 1600, field } = {}) => store(await toJpeg(buffer, { size, field }))

// Checks every photo before saving the first, so one bad file leaves nothing behind.
export async function savePhotos(files, { size = 1600, field } = {}) {
  const jpegs = []
  for (const file of files) jpegs.push(await toJpeg(file.buffer, { size, field }))
  const urls = []
  try {
    for (const jpeg of jpegs) urls.push(await store(jpeg))
  } catch (error) {
    await removePhotos(urls)
    throw error
  }
  return urls
}

// Clears photos whose issue or account was refused after they were saved. Only local files: never fails.
export const removePhotos = (urls) =>
  Promise.allSettled(
    [urls]
      .flat()
      .filter((url) => url?.startsWith('/uploads/'))
      .map((url) =>
        Promise.all([
          rm(path.join(config.uploadDir, path.basename(url)), { force: true }),
          Photo.deleteOne({ _id: path.basename(url) }),
        ]),
      ),
  )

// ID cards go to their own private collection and nowhere else. Check the image before creating the account.
export const prepareIdCard = (buffer) => toJpeg(buffer, { size: 1400, field: 'idCard' })

export const storeIdCard = (userId, jpeg) =>
  IdDocument.findOneAndUpdate(
    { user: userId },
    { $set: { image: jpeg, createdAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  )

// The bytes of a photo kept in the database, or null.
export const storedPhoto = async (name) => (await Photo.findById(name).lean())?.data?.buffer ?? null

// Turns a saved photo address into something Nodemailer can attach.
export async function photoSource(url) {
  if (!url.startsWith('/uploads/')) return { path: url }
  const data = await storedPhoto(path.basename(url))
  return data ? { content: Buffer.from(data) } : { path: path.join(config.uploadDir, path.basename(url)) }
}
