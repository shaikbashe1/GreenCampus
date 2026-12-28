// Creates .env from .env.example with random secrets. Never overwrites an existing .env.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const target = path.join(root, '.env')

if (existsSync(target)) {
  console.log('.env already exists. Nothing was changed.')
} else {
  copyFileSync(path.join(root, '.env.example'), target)
  const values = {
    JWT_SECRET: randomBytes(48).toString('base64url'),
    ADMIN_PASSWORD: randomBytes(9).toString('base64url'),
    SEED_PASSWORD: `green-${randomBytes(4).toString('hex')}`,
  }
  let text = readFileSync(target, 'utf8')
  for (const [key, value] of Object.entries(values)) {
    text = text.replace(new RegExp(`^${key}=$`, 'm'), `${key}=${value}`)
  }
  writeFileSync(target, text)
  console.log('Created .env. Open it to see ADMIN_PASSWORD and SEED_PASSWORD, then run "npm run seed".')
}
