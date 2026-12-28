import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { createApp } from './app.js'
import { config } from './config.js'
import { connectDb, disconnectDb } from './db.js'
import { startJobs } from './jobs/index.js'
import { User } from './models/index.js'
import { attachRealtime } from './services/realtime.js'

await connectDb({ waitForLocal: process.argv.includes('--wait-for-db') })

if (config.seedOnStart) {
  const { seed } = await import('./seed/seed.js')
  await seed()
}

const server = http.createServer(createApp())
attachRealtime(server)
server.listen(config.port, async () => {
  console.log(`GreenCampus server ready at http://localhost:${config.port}`)
  if (!config.isProduction) {
    const addresses = Object.values(networkInterfaces())
      .flat()
      .filter((item) => item && item.family === 'IPv4' && !item.internal)
      .map((item) => item.address)
    if (addresses.length) {
      console.log(`For a phone demo, set PUBLIC_URL in .env to one of: ${addresses.map((ip) => `http://${ip}:5173`).join('  ')}`)
    }
  }
  if (!(await User.exists({ role: 'campus_admin' }))) {
    console.log('There is no campus admin yet. Run "npm run seed" to create the admin and the demo data.')
  }
})
const stopJobs = startJobs()

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  stopJobs()
  server.close()
  await disconnectDb().catch(() => {})
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
