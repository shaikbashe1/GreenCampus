// Used by "npm run dev": keeps the local MongoDB running while the server restarts on file changes.
import { config } from './config.js'
import { startEmbeddedMongo } from './db.js'

if (config.mongoUri) {
  console.log('MONGODB_URI is set, so the local database is not needed.')
  setInterval(() => {}, 1 << 30)
} else {
  console.log('Starting the local database. The first run downloads MongoDB (about 630 MB).')
  let server
  try {
    server = await startEmbeddedMongo()
  } catch (error) {
    console.error(`\n${error.message}\n`)
    process.exit(1)
  }
  console.log(`Local database ready on port ${config.localMongo.port}. Data is kept in .data/db.`)
  const stop = async () => {
    await server.stop({ doCleanup: false })
    process.exit(0)
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}
