// npm run seed           adds the campus admin and demo data if they are missing
// npm run seed:fresh     deletes the local database first
import { connectDb, disconnectDb } from '../db.js'
import { demoLogins, seed } from './seed.js'

const fresh = process.argv.includes('--fresh')
let failed = false

try {
  await connectDb()
  if (fresh) console.log('Deleting the local database and starting again...')
  const added = await seed({ fresh })
  if (added.changed) {
    console.log(
      `Added ${added.departments} departments, ${added.admins} campus admin, ${added.people} accounts and ${added.issues} sample issues.`,
    )
  } else {
    console.log('Everything is already here. Nothing was changed.')
  }
  console.log('\nDemo logins')
  console.table(Object.fromEntries(demoLogins().map(({ email, ...rest }) => [email, rest])))
  console.log('Password for all of these: SEED_PASSWORD in .env')
  console.log('Campus admin: ADMIN_EMAIL and ADMIN_PASSWORD in .env. You choose a new password at the first login.')
} catch (error) {
  failed = true
  console.error(`\nThe seed stopped: ${error.message}`)
} finally {
  await disconnectDb().catch(() => {})
}
process.exit(failed ? 1 : 0)
