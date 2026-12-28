import { AuditLog } from '../models/index.js'

// Records an administrative action. `target` is a plain sentence, for example "Ravi Kumar (CSE student)".
export const audit = (actor, action, target, note) =>
  AuditLog.create({ actor: actor?._id, actorName: actor?.name ?? 'System', action, target, note })
