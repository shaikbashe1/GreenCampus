import { config } from '../config.js'
import { CATEGORY_LABELS } from '../lib/constants.js'
import { Issue } from '../models/index.js'
import { emailOverdue, placeOf } from '../services/issueEmails.js'
import { VISIBLE } from '../services/issueFilters.js'
import { findCampusAdmin, managerOf } from '../services/issueService.js'
import { ISSUE_POPULATE } from '../services/issueView.js'
import { notify } from '../services/notify.js'
import { emitChanged } from '../services/realtime.js'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

function describe(minutes) {
  if (minutes % 1440 === 0 && minutes > 1440) return plural(minutes / 1440, 'day')
  if (minutes % 60 === 0) return plural(minutes / 60, 'hour')
  return plural(minutes, 'minute')
}

const overdueAt = (now) => ({
  ...VISIBLE,
  status: { $ne: 'resolved' },
  dueAt: { $lt: now },
  escalatedAt: null,
})

async function announce(issue, limit) {
  const [manager, admin] = await Promise.all([managerOf(issue.department), findCampusAdmin()])
  const people = [manager.user, admin].filter(Boolean)
  const unique = people.filter((person, index) => people.findIndex((other) => other.equals(person)) === index)
  await notify(unique, {
    issue,
    link: `/issues/${issue._id}`,
    text: `Overdue: ${issue.code}, ${CATEGORY_LABELS[issue.category]} at ${placeOf(issue)}, was not resolved within ${limit}.`,
  })
  for (const person of unique) await emailOverdue(issue, person, limit)
}

// Tells the HOD and campus admin about each overdue issue once, ever. Returns how many were escalated.
export async function runEscalations(now = new Date()) {
  const due = await Issue.find(overdueAt(now)).sort({ dueAt: 1 }).select('_id severity').lean()
  let count = 0
  for (const { _id, severity } of due) {
    const limit = describe(config.overdueMinutes[severity])
    // Claiming it first means two checks running together cannot both send the message.
    const issue = await Issue.findOneAndUpdate(
      { _id, ...overdueAt(now) },
      {
        $set: { escalatedAt: now },
        $push: { history: { action: 'escalated', at: now, note: `Not resolved within ${limit}` } },
      },
      { returnDocument: 'after' },
    ).populate(ISSUE_POPULATE)
    if (!issue) continue
    count += 1
    // One failed message must not stop the rest from going out.
    await announce(issue, limit).catch((error) => console.error(`[jobs] could not announce ${issue.code}`, error))
  }
  if (count) emitChanged('issues')
  return count
}
