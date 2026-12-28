import { Task } from '../models/index.js'

// Frees the worker when the issue is finished or removed by some other route.
export const closeTasks = (issueId) =>
  Task.updateMany({ issue: issueId, open: true }, { $set: { state: 'cancelled', open: false, busy: false } })
