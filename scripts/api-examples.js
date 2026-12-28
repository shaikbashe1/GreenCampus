// Rebuilds docs/API-EXAMPLES.md with real answers from the running app and its demo data.
// Start the app and seed it first, then run: node scripts/api-examples.js
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const env = Object.fromEntries(
  readFileSync(path.join(root, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => /^[A-Z_0-9]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
)
const base = `http://localhost:${env.SERVER_PORT || 5000}/api`

async function login(email) {
  const response = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: env.SEED_PASSWORD }),
  })
  if (!response.ok) throw new Error(`Could not log in as ${email}. Run "npm run seed" first.`)
  return response.headers.getSetCookie()[0].split(';')[0]
}

// Lists keep their first item only, so the shape is easy to read.
const trim = (value) => {
  if (Array.isArray(value)) return value.length > 1 ? [trim(value[0]), `... ${value.length - 1} more`] : value.map(trim)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, trim(item)]))
  if (typeof value === 'string' && value.length > 160) return `${value.slice(0, 120)}...`
  return value
}

const cookies = {
  nobody: undefined,
  student: await login(env.SEED_STUDENT_EMAIL),
  'IT HOD': await login(env.SEED_IT_HOD_EMAIL),
  'CSE HOD': await login(env.SEED_CSE_HOD_EMAIL),
}
const get = async (who, address) => {
  const response = await fetch(base + address, { headers: cookies[who] ? { cookie: cookies[who] } : {} })
  return { status: response.status, body: await response.json() }
}

const queue = (await get('IT HOD', '/issues?status=in_progress&limit=1')).body.items[0]
const fixed = (await get('student', '/issues?status=resolved&limit=50')).body.items.find((issue) => !issue.isMine)
const examples = [
  ['Departments for the sign-up form', 'nobody', '/public/options'],
  ['Campus map', 'nobody', '/public/map'],
  ['Who is logged in', 'student', '/auth/me'],
  ['Nobody is logged in', 'nobody', '/auth/me'],
  ['Places for the report form', 'student', '/locations'],
  ['List of issues', 'student', '/issues?category=water&status=open'],
  ['One issue, as a student sees it', 'student', `/issues/${fixed.code}`],
  ['One issue, as its HOD sees it', 'IT HOD', `/issues/${queue.code}`],
  ['My reports', 'student', '/issues/mine'],
  ['Dashboard for the campus', 'student', '/dashboard'],
  ['Dashboard for one department', 'IT HOD', '/dashboard'],
  ['Leaderboard and badges', 'student', '/leaderboard'],
  ['Insights', 'IT HOD', '/insights'],
  ['Accounts waiting for approval', 'CSE HOD', '/approvals'],
  ['Notifications', 'IT HOD', '/notifications'],
  ['Error: not logged in', 'nobody', '/issues'],
  ['Error: wrong role', 'student', '/approvals'],
  ['Error: another department', 'CSE HOD', `/issues/${queue.code}`],
]

let text = `# API examples

Real answers from the running app with its demo data. Every name, ID and photo here is made up. Lists show their first item only.
The full contract is in \`API.md\`. Rebuild this page with \`node scripts/api-examples.js\` while the app is running.
`
for (const [title, who, address] of examples) {
  const { status, body } = await get(who, address)
  text += `\n## ${title}\n\n\`GET /api${address}\` as ${who}, answers ${status}\n\n\`\`\`json\n${JSON.stringify(trim(body), null, 2)}\n\`\`\`\n`
}
writeFileSync(path.join(root, 'docs', 'API-EXAMPLES.md'), text)
console.log(`Wrote ${examples.length} examples to docs/API-EXAMPLES.md`)
