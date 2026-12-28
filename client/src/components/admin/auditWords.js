// Turns each action the server records into words that read as a sentence: "<who> <words> <target>".
const WORDS = {
  'Approved account': 'approved the account of',
  'Rejected account': 'rejected the account of',
  'Deactivated account': 'deactivated the account of',
  'Reactivated account': 'reactivated the account of',
  'Sent password link': 'sent a password link to',
  'Deleted account': 'deleted the account of',
  'Assigned HOD': 'assigned an HOD:',
  'Replaced HOD': 'replaced the HOD with',
  'Removed HOD': 'removed the HOD',
  'Added department': 'added the department',
  'Changed department': 'changed the department',
  'Deleted department': 'deleted the department',
  'Added place': 'added the place',
  'Changed place': 'changed the place',
  'Switched on place': 'switched on the place',
  'Switched off place': 'switched off the place',
  'Deleted place': 'deleted the place',
  'Issue moved': 'moved',
  'Issue marked as duplicate': 'closed as a duplicate',
  'Issue marked as spam': 'closed as spam',
}

export const auditWords = (action) =>
  WORDS[action] ?? `${action.replace(/[._]+/g, ' ').trim().replace(/^./, (letter) => letter.toLowerCase())}:`
