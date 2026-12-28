import cron from 'node-cron'
import { runEscalations } from './escalate.js'

// Starts the background checks and returns a function that stops them.
export function startJobs() {
  const check = () => runEscalations().catch((error) => console.error('[jobs] overdue check failed', error))
  // Also runs once now, to catch anything that became overdue while the server was off.
  check()
  const task = cron.schedule('* * * * *', check)
  return () => task.stop()
}
