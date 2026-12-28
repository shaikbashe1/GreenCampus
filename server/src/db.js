import { mkdirSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import mongoose from 'mongoose'
import { config } from './config.js'
import { forgetTransactionSupport } from './lib/transaction.js'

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
export const REPLICA_SET_NAME = 'greencampus'

// Runs a real MongoDB from .data/ so nobody has to install one. The first run downloads it.
//
// This one is a plain server, not a replica set, so it cannot run transactions: withTransaction() notices
// and falls back to plain writes. mongodb-memory-server's replica set cannot keep a folder of saved data
// (it empties .data/db and then refuses to start a second time), and losing the reports and accounts kept
// there would be far worse than losing atomic writes while developing. A hosted database such as MongoDB
// Atlas is always a replica set, so transactions are on there, and the tests prove them on a replica set
// of their own.
export async function startEmbeddedMongo() {
  const { MongoMemoryServer } = await import('mongodb-memory-server-core')
  const dbPath = path.join(config.dataDir, 'db')
  mkdirSync(dbPath, { recursive: true })
  try {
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
  } catch (error) {
    throw new Error(
      `The local database in .data/db did not start.\n` +
        `  Another program may be using port ${config.localMongo.port}: close it, or set LOCAL_MONGO_PORT in .env.\n` +
        `  If that is not it, run "npm run seed:fresh" to start again with demo data. That deletes everything\n` +
        `  in .data/db, so copy the folder first if you want to keep the reports and accounts in it.\n` +
        `  MongoDB said: ${error?.message ?? error}`,
      { cause: error },
    )
  }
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
  forgetTransactionSupport()
  const target = uri ?? (await resolveUri({ waitForLocal }))
  // 10 is plenty for one small server, and a free Atlas cluster allows only so many connections at once.
  await mongoose.connect(target, { serverSelectionTimeoutMS: 15000, maxPoolSize: 10 })
  // Unique indexes enforce rules such as "one campus admin", so they must exist before the first request.
  // This also creates each collection, which a transaction cannot do for itself.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()))
}

export async function disconnectDb() {
  await mongoose.disconnect()
  if (embedded) await embedded.stop({ doCleanup: false })
  embedded = null
}
