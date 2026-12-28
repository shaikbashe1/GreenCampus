import mongoose from 'mongoose'

// MongoDB can only run a transaction on a replica set or a sharded cluster. The local database and
// MongoDB Atlas are both replica sets, so transactions normally work. Someone who points MONGODB_URI
// at a plain standalone server still gets a working app, with one warning that writes are not atomic.
let support = null

export function forgetTransactionSupport() {
  support = null
}

function checkSupport() {
  support ??= mongoose.connection
    .db.admin()
    .command({ hello: 1 })
    .then((info) => Boolean(info.setName) || info.msg === 'isdbgrid')
    .catch(() => false)
    .then((ok) => {
      if (!ok) {
        console.warn(
          '[database] This database is not a replica set, so transactions are off and writes are not atomic. ' +
            'Use the built-in local database or MongoDB Atlas to turn them back on.',
        )
      }
      return ok
    })
  return support
}

// Runs `work(session)` as one transaction: either every write inside it happens, or none does.
// Pass the session to EVERY query inside, as `{ session }`. Without transaction support the session
// is null, which those same queries accept, so the code reads the same either way.
//
// Only database writes belong inside. Saving a photo, sending an email, adding a notification and
// sending a socket message cannot be rolled back, so they go after the transaction has committed.
export async function withTransaction(work) {
  if (!(await checkSupport())) return work(null)
  const session = await mongoose.startSession()
  try {
    let result
    // The driver retries the usual transient conflicts, so two people acting at once still works.
    await session.withTransaction(async () => {
      result = await work(session)
    })
    return result
  } finally {
    await session.endSession()
  }
}
