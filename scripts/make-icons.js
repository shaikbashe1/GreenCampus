// Rebuilds the app icons from client/public/icon.svg. Run it only when the logo changes.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const dir = path.resolve(import.meta.dirname, '..', 'client', 'public')
const svg = readFileSync(path.join(dir, 'icon.svg'))
for (const size of [192, 512]) {
  await sharp(svg, { density: 600 }).resize(size, size).png().toFile(path.join(dir, `icon-${size}.png`))
}
// Phones crop maskable icons to a circle, so the logo sits inside a wider margin.
const inner = await sharp(svg, { density: 600 }).resize(380, 380).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#14532D' } })
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile(path.join(dir, 'icon-maskable-512.png'))
console.log('Icons written to client/public.')
