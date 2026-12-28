import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { config } from '../src/config.js'
import { MONGO_BINARY } from '../src/db.js'

// One temporary MongoDB and one photo folder for the whole run. Each test file uses its own database.
export default async function setup() {
  const uploads = path.join(config.dataDir, 'test-uploads', `run-${process.pid}-${Date.now()}`)
  await mkdir(uploads, { recursive: true })
  process.env.TEST_UPLOAD_DIR = uploads
  const server = await MongoMemoryServer.create({ binary: MONGO_BINARY })
  process.env.TEST_MONGO_URI = server.getUri()
  return async () => {
    await server.stop()
    await rm(uploads, { recursive: true, force: true })
  }
}
