import { rm } from 'node:fs/promises'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { config } from '../src/config.js'
import { MONGO_BINARY } from '../src/db.js'

// One temporary MongoDB for the whole run. Each test file uses its own database inside it.
export default async function setup() {
  const server = await MongoMemoryServer.create({ binary: MONGO_BINARY })
  process.env.TEST_MONGO_URI = server.getUri()
  return async () => {
    await server.stop()
    await rm(config.uploadDir, { recursive: true, force: true })
  }
}
