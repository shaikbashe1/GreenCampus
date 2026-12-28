import { mkdirSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import mongoose from 'mongoose'
import { config } from './config.js'

const HOST = '127.0.0.1'
const localUri = () => `mongodb://${HOST}:${config.localMongo.port}/${config.localMongo.dbName}`
let embedded = null

const portOpen = () =>
  new Promise((resolve) => {
    const socket = net.connect({ host: HOST, port: config.localMongo.port })
    const finish = (open) => {
      socket.destroy()
      resolve(open)
    }
    socket.setTimeout(500, () => finish(false))
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
  })

export const MONGO_BINARY = { version: '7.0.24', downloadDir: path.join(config.dataDir, 'mongodb-binaries') }

// Runs a real MongoDB from .data/ so nobody has to install one. The first run downloads it.
export async function startEmbeddedMongo() {
  const { MongoMemoryServer } = await import('mongodb-memory-server-core')
  const dbPath = path.join(config.dataDir, 'db')
  mkdirSync(dbPath, { recursive: true })
  embedded = await MongoMemoryServer.create({
    binary: MONGO_BINARY,
    instance: {
      port: config.localMongo.port,
      portGeneration: false,
      ip: HOST,
      dbPath,
      dbName: config.localMongo.dbName,
      storageEngine: 'wiredTiger',
    },
  })
  return embedded
}

async function resolveUri({ waitForLocal }) {
  if (config.mongoUri) return config.mongoUri
  if (config.isProduction) throw new Error('Set MONGODB_URI before starting in production.')
  if (await portOpen()) return localUri()
  if (waitForLocal) {
    console.log('Waiting for the local database. The first run downloads MongoDB, which can take a few minutes.')
    while (!(await portOpen())) await new Promise((resolve) => setTimeout(resolve, 500))
    return localUri()
  }
  await startEmbeddedMongo()
  return localUri()
}

export async function connectDb({ uri, waitForLocal = false } = {}) {
  mongoose.set('strictQuery', true)
  const target = uri ?? (await resolveUri({ waitForLocal }))
  await mongoose.connect(target, { serverSelectionTimeoutMS: 15000 })
  // Unique indexes enforce rules such as "one campus admin", so they must exist before the first request.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()))
}

export async function disconnectDb() {
  await mongoose.disconnect()
  if (embedded) await embedded.stop({ doCleanup: false })
  embedded = null
}
