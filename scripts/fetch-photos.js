// Downloads the real photographs used by the demo data into server/src/seed/photos/.
//
// Every photo here is public domain or CC0, so it can be used freely with no attribution.
// server/src/seed/photos/CREDITS.md records where each one came from.
//
// Run it with: node scripts/fetch-photos.js
// It skips files that are already there, so it is safe to run again. Add a photo by putting a new
// entry in PHOTOS below, with a licence you have checked yourself.
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const OUT = path.resolve(import.meta.dirname, '..', 'server', 'src', 'seed', 'photos')
const WIDTH = 1200
const QUALITY = 78

// name: the file written. url: where to download it. The rest is recorded in CREDITS.md.
const PHOTOS = [
  {
    name: 'water-before-1.jpg',
    shows: 'A tap left running, water streaming from it',
    url: 'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvdXB3azYxNzc5ODc5LXdpa2ltZWRpYS1pbWFnZS1rb3dsOXZreC5qcGc.jpg',
    title: 'leaky faucet dripping water Bessengue',
    source: 'rawpixel (from Wikimedia Commons)',
    licence: 'CC0 1.0',
  },
  {
    name: 'water-before-2.jpg',
    shows: 'An old outdoor tap gushing water down a wall',
    url: 'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg0ODg0NzQtaW1hZ2Uta3d2dmR0bTAuanBn.jpg',
    title: 'Free dripping water faucet image',
    source: 'rawpixel',
    licence: 'CC0 1.0',
  },
  {
    name: 'water-before-3.jpg',
    shows: 'A garden tap dripping, green garden behind it',
    url: 'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvdXB3azYyMTgyMDE3LXdpa2ltZWRpYS1pbWFnZS1rb3duaTExZC5qcGc.jpg',
    title: 'Outdoor tap faucet drips water',
    source: 'rawpixel (from Wikimedia Commons)',
    licence: 'CC0 1.0',
  },
  {
    name: 'water-after-1.jpg',
    shows: 'A clean chrome tap over a dry white basin',
    url: 'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4MTIwNjA4MC1pbWFnZS1rd3Z3NTV6Zy5qcGc.jpg',
    title: 'Water tap bathroom sink',
    source: 'rawpixel',
    licence: 'CC0 1.0',
  },
  {
    name: 'water-after-2.jpg',
    shows: 'A clean washroom with a dry basin and tidy tiling',
    url: 'https://cdn.stocksnap.io/img-thumbs/960w/F4CZ0LN5OO.jpg',
    title: 'Modern Bathroom',
    source: 'StockSnap.io (F4CZ0LN5OO)',
    licence: 'CC0 1.0',
  },
  {
    name: 'water-after-3.jpg',
    shows: 'A clean wall-mounted wash basin, no leak',
    url: 'https://live.staticflickr.com/29/95565646_fafbe7396e_b.jpg',
    title: 'Lavabo',
    source: 'Flickr (photo 95565646)',
    licence: 'CC0 1.0',
  },
  {
    name: 'electricity-before-1.jpg',
    shows: 'A fluorescent tube left switched on',
    url: 'https://upload.wikimedia.org/wikipedia/commons/4/4f/Fluorescent_light_strip_2_tube.JPG',
    title: 'Fluorescent light strip 2 tube',
    source: 'Wikimedia Commons',
    licence: 'CC0 1.0',
  },
  {
    name: 'electricity-before-2.jpg',
    shows: 'A corridor with every ceiling light burning and nobody there',
    url: 'https://live.staticflickr.com/5165/5382706744_fd4ddb900b_b.jpg',
    title: 'SSPX0157',
    source: 'Flickr (photo 5382706744)',
    licence: 'CC0 1.0',
  },
  {
    name: 'electricity-after-1.jpg',
    shows: 'A wall switch turned off',
    url: 'https://cdn.stocksnap.io/img-thumbs/960w/GCFFRMA9VR.jpg',
    title: 'Light Switch',
    source: 'StockSnap.io (GCFFRMA9VR)',
    licence: 'CC0 1.0',
  },
  {
    name: 'electricity-after-2.jpg',
    shows: 'An empty classroom with the lights off, lit only by daylight',
    url: 'https://live.staticflickr.com/3243/2681251258_7a9e1b1aee_b.jpg',
    title: '2008_07_18',
    source: 'Flickr (photo 2681251258)',
    licence: 'CC0 1.0',
  },
]

async function fetchOne(photo) {
  const target = path.join(OUT, photo.name)
  if (existsSync(target)) return 'already here'
  const response = await fetch(photo.url, {
    headers: { 'User-Agent': 'GreenCampus demo seed' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  const jpeg = await sharp(Buffer.from(await response.arrayBuffer()))
    .rotate()
    .resize(WIDTH, WIDTH, { fit: 'inside', withoutEnlargement: true })
    // No metadata is copied, so nothing about the camera or place travels with the file.
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toBuffer()
  await writeFile(target, jpeg)
  return `${Math.round(jpeg.length / 1024)} KB`
}

await mkdir(OUT, { recursive: true })
let failed = 0
for (const photo of PHOTOS) {
  try {
    console.log(`${photo.name.padEnd(26)} ${await fetchOne(photo)}`)
  } catch (error) {
    failed += 1
    console.log(`${photo.name.padEnd(26)} could not be downloaded: ${error.message}`)
  }
}
console.log(
  failed
    ? `\n${PHOTOS.length - failed} of ${PHOTOS.length} photos are ready. The demo draws a picture for anything missing.`
    : `\nAll ${PHOTOS.length} photos are ready in server/src/seed/photos.`,
)

export { PHOTOS }
