import cron from 'node-cron'
import { runEscalations } from './escalate.js'

const check = () => runEscalations().catch((error) => console.error('[jobs] overdue check failed', error))

// Starts the background checks and returns a function that stops them. Used where a process stays alive.
export function startJobs() {
  // Also runs once now, to catch anything that became overdue while the server was off.
  check()
  const task = cron.schedule('* * * * *', check)
  return () => task.stop()
}

const EVERY = 60 * 1000
let last = 0

// For a serverless host, which has no timer of its own: called on incoming requests, at most once a
// minute, and never waited for. Each issue is still escalated only once, whichever copy gets there first.
export function overdueSweep() {
  if (Date.now() - last < EVERY) return
  last = Date.now()
  check()
}
