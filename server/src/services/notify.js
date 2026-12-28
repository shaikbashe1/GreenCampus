import { Notification } from '../models/index.js'
import { emitToUsers } from './realtime.js'

// Adds an in-app notification for each person once, skipping blanks and repeats.
// `link` is a path inside the app, for example `/issues/${issue._id}`.
export async function notify(users, { text, link, issue }) {
  const ids = [...new Set([users].flat().filter(Boolean).map((user) => String(user._id ?? user)))]
  if (ids.length === 0) return
  await Notification.insertMany(ids.map((user) => ({ user, text, link, issue: issue?._id ?? issue })))
  emitToUsers(ids, 'notification')
}
