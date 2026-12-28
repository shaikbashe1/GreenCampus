import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { config } from '../src/config.js'
import { MONGO_BINARY, REPLICA_SET_NAME } from '../src/db.js'

// One temporary MongoDB and one photo folder for the whole run. Each test file uses its own database.
// It is a one-node replica set, like the local and hosted databases, so transactions work in tests too.
export default async function setup() {
  const uploads = path.join(config.dataDir, 'test-uploads', `run-${process.pid}-${Date.now()}`)
  await mkdir(uploads, { recursive: true })
  process.env.TEST_UPLOAD_DIR = uploads
  const server = await MongoMemoryReplSet.create({
    binary: MONGO_BINARY,
    // In memory, on a port of its own, so a test run never touches the real .data/db.
    replSet: { count: 1, name: REPLICA_SET_NAME, storageEngine: 'wiredTiger' },
  })
  process.env.TEST_MONGO_URI = server.getUri()
  return async () => {
    await server.stop()
    await rm(uploads, { recursive: true, force: true })
  }
}
