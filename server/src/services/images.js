import { createHash, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { config } from '../config.js'
import { HttpError, badRequest } from '../lib/errors.js'
import { IdDocument } from '../models/index.js'

// Small hosts have little memory, so decode one photo at a time and keep nothing cached.
sharp.concurrency(1)
sharp.cache(false)

// Decodes and re-encodes the upload. This proves it is a real image and drops all metadata, GPS included.
async function toJpeg(buffer, { size, field }) {
  try {
    return await sharp(buffer, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer()
  } catch {
    const message = 'We could not read that photo. Use a JPG or PNG image.'
    throw badRequest(message, field ? { [field]: message } : undefined)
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

// Saves an issue photo or profile photo and returns the address to show it from.
export async function savePhoto(buffer, { size = 1600, field } = {}) {
  const jpeg = await toJpeg(buffer, { size, field })
  if (usesCloudinary()) return uploadToCloudinary(jpeg)
  await mkdir(config.uploadDir, { recursive: true })
  const name = `${randomUUID()}.jpg`
  await writeFile(path.join(config.uploadDir, name), jpeg)
  return `/uploads/${name}`
}

export const savePhotos = async (files, options) => {
  const urls = []
  for (const file of files) urls.push(await savePhoto(file.buffer, options))
  return urls
}

// ID cards go to their own private collection and nowhere else. Check the image before creating the account.
export const prepareIdCard = (buffer) => toJpeg(buffer, { size: 1400, field: 'idCard' })

export const storeIdCard = (userId, jpeg) =>
  IdDocument.findOneAndUpdate(
    { user: userId },
    { $set: { image: jpeg, createdAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  )

// Turns a saved photo address into something Nodemailer can attach.
export const photoSource = (url) =>
  url.startsWith('/uploads/') ? path.join(config.uploadDir, path.basename(url)) : url
