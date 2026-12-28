// npm run reset-admin    puts the campus admin back to ADMIN_PASSWORD from .env
import { connectDb, disconnectDb } from '../db.js'
import { resetAdminPassword } from './seed.js'

let failed = false

try {
  await connectDb()
  const admin = await resetAdminPassword()
  if (admin) {
    console.log(`The password for ${admin.email} is now ADMIN_PASSWORD from .env. You choose a new one at the next login.`)
  } else {
    failed = true
    console.error('There is no campus admin yet. Run "npm run seed" to create one.')
  }
} catch (error) {
  failed = true
  console.error(`Nothing was changed: ${error.message}`)
} finally {
  await disconnectDb().catch(() => {})
}
process.exit(failed ? 1 : 0)
