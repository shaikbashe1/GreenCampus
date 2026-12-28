// Checks a live GreenCampus against the list in docs/DEPLOY.md.
// Usage: node scripts/check-deploy.js https://your-name.onrender.com
// It only reads: it signs nothing in, changes nothing and needs no passwords.

const base = (process.argv[2] ?? '').replace(/\/+$/, '')
if (!/^https?:\/\/.+/.test(base)) {
  console.error('Give the address of the live site, for example:\n  node scripts/check-deploy.js https://greencampus.onrender.com')
  process.exit(1)
}

const results = []
const check = (name, passed, detail = '') => results.push({ name, passed, detail })

// The free plan sleeps, so the first call can take a minute to wake the service.
async function visit(path, options = {}) {
  const started = Date.now()
  const response = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(90_000), ...options })
  return { response, ms: Date.now() - started }
}

console.log(`Checking ${base}\nThe first call can take a minute if the service was asleep.\n`)

try {
  // 1. Health, which also proves the database is connected.
  const { response, ms } = await visit('/api/health')
  const health = await response.json().catch(() => null)
  check('The server answers', response.status === 200, `${ms} ms`)
  check('The database is connected', health?.ok === true, health?.ok === false ? 'health says ok: false' : '')
  if (ms > 20_000) console.log('   (that was slow, so the service had gone to sleep)\n')
} catch (error) {
  check('The server answers', false, error.name === 'TimeoutError' ? 'no answer within 90 seconds' : error.message)
  check('The database is connected', false, 'could not ask')
}

try {
  // 2. The website itself, and a deep link, which proves the routes fall back to the page.
  const home = await visit('/')
  const homeText = await home.response.text()
  check('The website loads', home.response.status === 200 && homeText.includes('<div id="root">'),
    home.response.status === 404 ? 'the client was not built: the build command needs "npm run build"' : `status ${home.response.status}`)

  const deep = await visit('/login')
  check('A deep link works', deep.response.status === 200 && (await deep.response.text()).includes('<div id="root">'), `status ${deep.response.status}`)

  // 3. Security headers on the page.
  const headers = home.response.headers
  const csp = headers.get('content-security-policy')
  check('Security headers are set', Boolean(csp) && headers.get('x-content-type-options') === 'nosniff',
    [csp ? null : 'no content-security-policy', headers.get('x-content-type-options') ? null : 'no x-content-type-options'].filter(Boolean).join(', '))

  // Over plain http there is nothing to enforce, so the check passes and says it was skipped.
  const live = base.startsWith('https')
  const hsts = Boolean(headers.get('strict-transport-security'))
  check('HTTPS is enforced', !live || hsts,
    !live ? 'skipped, this address is plain http' : hsts ? '' : 'no strict-transport-security: is NODE_ENV set to production?')
} catch (error) {
  check('The website loads', false, error.message)
}

try {
  // 4. The public map, which needs no login and proves the data is really there.
  const { response } = await visit('/api/public/map')
  const map = await response.json().catch(() => null)
  const blocks = map?.blocks?.length ?? 0
  check('The campus map has data', response.status === 200 && blocks > 0,
    blocks === 0 ? 'no blocks: has the data been seeded? Set SEED_ON_START=true once' : `${blocks} blocks`)
} catch (error) {
  check('The campus map has data', false, error.message)
}

try {
  // 5. A private endpoint must refuse politely, not crash and not let anyone in.
  const { response } = await visit('/api/issues')
  const body = await response.json().catch(() => null)
  check('Private pages refuse strangers', response.status === 401 && body?.error?.code === 'LOGIN_REQUIRED',
    `status ${response.status}`)
} catch (error) {
  check('Private pages refuse strangers', false, error.message)
}

try {
  // 6. The session cookie's settings. A wrong login still sets nothing, so ask the logout route,
  //    which always answers and clears the cookie, showing the same flags a real session would use.
  const { response } = await visit('/api/auth/logout', { method: 'POST' })
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith('gc_session'))
  const has = (flag) => Boolean(cookie) && cookie.toLowerCase().includes(flag)
  const secureNeeded = base.startsWith('https')
  check('The session cookie is safe', Boolean(cookie) && has('httponly') && has('samesite=lax') && (!secureNeeded || has('secure')),
    !cookie ? 'no cookie was set' : [has('httponly') ? null : 'not HttpOnly', has('samesite=lax') ? null : 'not SameSite=Lax',
      secureNeeded && !has('secure') ? 'not Secure: set NODE_ENV to production' : null].filter(Boolean).join(', '))
} catch (error) {
  check('The session cookie is safe', false, error.message)
}

const failed = results.filter((item) => !item.passed)
console.log(results.map(({ name, passed, detail }) => `${passed ? 'OK     ' : 'PROBLEM'} ${name}${detail ? `  (${detail})` : ''}`).join('\n'))
console.log(
  failed.length === 0
    ? '\nEverything passed. Now walk the checklist in docs/DEPLOY.md by hand: sign up, report an issue and check the outbox.'
    : `\n${failed.length} of ${results.length} checks failed. docs/DEPLOY.md has a table of what each problem usually means.`,
)
process.exit(failed.length === 0 ? 0 : 1)
