import { AuditLog } from '../models/index.js'

// Records an administrative action. `target` is a plain sentence, for example "Ravi Kumar (CSE student)".
// Pass a session to record it as part of the same change, so the entry and the change stand or fall together.
export const audit = (actor, action, target, note, session) =>
  AuditLog.create([{ actor: actor?._id, actorName: actor?.name ?? 'System', action, target, note }], { session }).then(
    ([entry]) => entry,
  )
