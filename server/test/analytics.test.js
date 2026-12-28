import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { computePriority, Department, Issue, Location, User } from '../src/models/index.js'
import { dayKey } from '../src/services/dashboard.js'
import { getInsights } from '../src/services/insights.js'
import { makeDepartment, makeLocation, makeUser, startTestApp, stopTestApp } from './helpers.js'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const daysAgo = (days) => new Date(Date.now() - days * DAY)
const hoursAfter = (date, hours) => new Date(date.getTime() + hours * HOUR)

let app
let cse, it_, common
let itLab, itCorridor, cseLab, library
let asha, ravi, teacher, itHod, cseHod, admin
let codeNumber = 0

beforeAll(async () => {
  app = await startTestApp()
  cse = await makeDepartment('CSE')
  it_ = await makeDepartment('IT')
  common = await makeDepartment('COMMON', { name: 'Common areas', isCommonArea: true })
  itLab = await makeLocation(it_)
  itCorridor = await makeLocation(it_, { name: 'Corridor' })
  cseLab = await makeLocation(cse)
  library = await makeLocation(common, { block: 'Library', floor: 'Ground floor', name: 'Reading hall' })
  asha = await makeUser('student', cse, { name: 'Asha Sample' })
  ravi = await makeUser('student', it_, { name: 'Ravi Sample' })
  teacher = await makeUser('faculty', it_)
  itHod = await makeUser('hod', it_)
  cseHod = await makeUser('hod', cse)
  admin = await makeUser('campus_admin')
})
afterAll(stopTestApp)
beforeEach(() => Issue.deleteMany({}))

// Signs a session directly, so these tests do not depend on the login route.
const cookieFor = (user) =>
  `gc_session=${jwt.sign({ sub: String(user._id), v: user.sessionVersion }, config.jwtSecret, { expiresIn: '1h' })}`
const get = (user, path) => {
  const call = request(app).get(path)
  return user ? call.set('Cookie', cookieFor(user)) : call
}

const makeIssue = (location, extra = {}) => {
  codeNumber += 1
  const severity = extra.severity ?? 'low'
  return Issue.create({
    code: `T-${String(codeNumber).padStart(4, '0')}`,
    reporter: asha._id,
    department: location.department,
    location: location._id,
    category: 'water',
    severity,
    description: 'Private description of the problem',
    beforePhotos: ['/uploads/sample.jpg'],
    dueAt: new Date(Date.now() + 7 * DAY),
    priority: computePriority({ severity }),
    ...extra,
  })
}
const makeResolved = (location, createdAt, hours, extra = {}) =>
  makeIssue(location, { status: 'resolved', createdAt, resolvedAt: hoursAfter(createdAt, hours), ...extra })

const row = (rows, category) => rows.find((item) => item.category === category)

describe('who may see what', () => {
  it('asks people to log in, and keeps waiting accounts and students out', async () => {
    const waiting = await makeUser('student', cse, { accountStatus: 'pending_approval' })
    for (const path of ['/api/dashboard', '/api/leaderboard', '/api/insights']) {
      expect((await get(null, path)).status).toBe(401)
      expect((await get(waiting, path)).status).toBe(403)
    }
    expect((await get(asha, '/api/insights')).status).toBe(403)
    expect((await get(teacher, '/api/insights')).status).toBe(403)
    expect((await get(itHod, '/api/insights')).status).toBe(200)
    expect((await get(admin, '/api/insights')).status).toBe(200)
  })
})

describe('dashboard', () => {
  beforeEach(async () => {
    await makeIssue(itLab)
    await makeIssue(itLab, { status: 'in_progress', dueAt: daysAgo(1) })
    await makeResolved(itLab, daysAgo(5), 10, { rating: { stars: 4 } })
    await makeResolved(cseLab, daysAgo(6), 20, { category: 'electricity', rating: { stars: 5 }, reporter: ravi._id })
    await makeIssue(library, { category: 'waste', reporter: teacher._id, dueAt: daysAgo(2) })
    // Neither of these may show up anywhere.
    await makeIssue(itLab, { hidden: { by: itHod._id, kind: 'spam', reason: 'Not a real problem' } })
    await makeResolved(cseLab, daysAgo(3), 500, {
      rating: { stars: 1 },
      hidden: { by: cseHod._id, kind: 'duplicate', reason: 'Same as another report' },
    })
  })

  it('adds up the whole campus for the campus admin', async () => {
    const { status, body } = await get(admin, '/api/dashboard')
    expect(status).toBe(200)
    expect(body.scope).toBe('campus')
    expect(body.department).toBeNull()
    expect(body.totals).toEqual({ total: 5, pending: 2, in_progress: 1, resolved: 2, overdue: 2 })
    expect(body.byCategory.map((item) => item.category)).toEqual(['water', 'electricity', 'waste', 'green', 'other'])
    expect(row(body.byCategory, 'water')).toEqual({ category: 'water', total: 3, pending: 1, in_progress: 1, resolved: 1 })
    expect(row(body.byCategory, 'electricity')).toMatchObject({ total: 1, resolved: 1 })
    expect(row(body.byCategory, 'waste')).toMatchObject({ total: 1, pending: 1 })
    expect(row(body.byCategory, 'green').total).toBe(0)
    expect(body.byDepartment.map((item) => [item.department.code, item.total])).toEqual([['IT', 3], ['COMMON', 1], ['CSE', 1]])
    expect(body.averageResolutionHours).toBe(15)
    expect(body.averageRating).toEqual({ stars: 4.5, count: 2 })
    expect(body.ratings.map((item) => [item.department.code, item.stars, item.count])).toEqual([['CSE', 5, 1], ['IT', 4, 1]])
    expect(body.mine).toBeNull()
  })

  it('lists the five goals with their own category counts', async () => {
    const { body } = await get(admin, '/api/dashboard')
    expect(body.sdg).toEqual([
      { goal: 6, name: 'Clean water and sanitation', category: 'water', total: 3, resolved: 1 },
      { goal: 7, name: 'Affordable and clean energy', category: 'electricity', total: 1, resolved: 1 },
      { goal: 12, name: 'Responsible consumption and production', category: 'waste', total: 1, resolved: 0 },
      { goal: 11, name: 'Sustainable cities and communities', category: 'green', total: 0, resolved: 0 },
      { goal: 13, name: 'Climate action', category: 'other', total: 0, resolved: 0 },
    ])
  })

  it('shows an HOD their own department only', async () => {
    const { body } = await get(itHod, '/api/dashboard')
    expect(body.scope).toBe('department')
    expect(body.department.code).toBe('IT')
    expect(body.totals).toEqual({ total: 3, pending: 1, in_progress: 1, resolved: 1, overdue: 1 })
    expect(body.byDepartment.map((item) => item.department.code)).toEqual(['IT'])
    expect(row(body.byCategory, 'electricity').total).toBe(0)
    expect(body.averageResolutionHours).toBe(10)
    expect(body.averageRating).toEqual({ stars: 4, count: 1 })
    expect(body.ratings).toHaveLength(1)
    expect(body.trend.reduce((sum, day) => sum + day.reported, 0)).toBe(3)
    expect(body.mine).toBeNull()
  })

  it('shows students and faculty the campus and their own numbers', async () => {
    const student = (await get(asha, '/api/dashboard')).body
    expect(student.scope).toBe('campus')
    expect(student.totals.total).toBe(5)
    expect(student.mine).toEqual({ total: 3, pending: 1, in_progress: 1, resolved: 1 })
    const faculty = (await get(teacher, '/api/dashboard')).body
    expect(faculty.mine).toEqual({ total: 1, pending: 1, in_progress: 0, resolved: 0 })
  })

  it('has nothing to average before anything is fixed', async () => {
    await Issue.deleteMany({})
    const { body } = await get(asha, '/api/dashboard')
    expect(body.totals).toEqual({ total: 0, pending: 0, in_progress: 0, resolved: 0, overdue: 0 })
    expect(body.averageResolutionHours).toBeNull()
    expect(body.averageRating).toBeNull()
    expect(body.ratings).toEqual([])
    expect(body.byCategory).toHaveLength(5)
    expect(body.trend).toHaveLength(30)
  })
})

describe('30-day trend', () => {
  it('covers 30 days in a row up to today, counting reports and fixes on their own day', async () => {
    await makeIssue(itLab)
    await makeIssue(itLab, { createdAt: daysAgo(3) })
    await makeIssue(cseLab, { createdAt: daysAgo(3) })
    await makeIssue(cseLab, { createdAt: daysAgo(45) })
    const fixed = await makeResolved(itLab, daysAgo(40), 24 * 38)
    // Reopened after a fix: it is not resolved any more, so it is not counted as a fix.
    await makeIssue(itLab, { createdAt: daysAgo(20), status: 'in_progress', resolvedAt: daysAgo(10), reopenCount: 1 })

    const { trend } = (await get(admin, '/api/dashboard')).body
    expect(trend).toHaveLength(30)
    expect(trend.at(-1).date).toBe(dayKey(new Date()))
    for (let index = 1; index < trend.length; index += 1) {
      expect(Date.parse(trend[index].date) - Date.parse(trend[index - 1].date)).toBe(DAY)
    }
    const on = (date) => trend.find((day) => day.date === dayKey(date))
    expect(on(new Date()).reported).toBe(1)
    expect(on(daysAgo(3)).reported).toBe(2)
    expect(on(fixed.resolvedAt).resolved).toBe(1)
    expect(trend.reduce((sum, day) => sum + day.reported, 0)).toBe(4)
    expect(trend.reduce((sum, day) => sum + day.resolved, 0)).toBe(1)
  })

  it('uses the campus day, not the UTC day', async () => {
    // 00:30 in India is still the evening before in UTC.
    const day = dayKey(daysAgo(2))
    await makeIssue(itLab, { createdAt: new Date(`${day}T00:30:00+05:30`) })
    const { trend } = (await get(admin, '/api/dashboard')).body
    expect(trend.find((item) => item.date === day).reported).toBe(1)
  })
})

describe('leaderboard', () => {
  it('ranks the top five students by resolved reports, earliest first on a tie', async () => {
    const more = []
    for (const name of ['Bala', 'Chitra', 'Dev', 'Esha']) more.push(await makeUser('student', cse, { name: `${name} Sample` }))
    const [bala, chitra, dev, esha] = more
    const give = async (user, count, lastFixDaysAgo) => {
      for (let index = 0; index < count; index += 1) {
        await makeResolved(cseLab, daysAgo(lastFixDaysAgo + 1 + index), 24, { reporter: user._id })
      }
    }
    await give(asha, 6, 1)
    await give(ravi, 2, 3)
    await give(bala, 2, 5)
    await give(chitra, 1, 2)
    await give(dev, 1, 4)
    await give(esha, 1, 1)
    await give(teacher, 9, 1)

    const { students } = (await get(ravi, '/api/leaderboard')).body
    expect(students.map((item) => [item.rank, item.name, item.resolved])).toEqual([
      [1, 'Asha Sample', 6],
      [2, 'Bala Sample', 2],
      [3, 'Ravi Sample', 2],
      [4, 'Dev Sample', 1],
      [5, 'Chitra Sample', 1],
    ])
    expect(students[0].badge).toBe('Eco Warrior')
    expect(students[1].badge).toBe('Green Starter')
    expect(students[0].department.code).toBe('CSE')
    expect(students.map((item) => item.isMe)).toEqual([false, false, true, false, false])
    await User.deleteMany({ _id: { $in: more.map((user) => user._id) } })
  })

  it('gives credit only while an issue stays resolved and visible', async () => {
    const issue = await makeResolved(itLab, daysAgo(4), 10)
    await makeIssue(itLab)
    await makeResolved(itLab, daysAgo(4), 10, { hidden: { by: itHod._id, kind: 'spam', reason: 'Not real' } })

    let { students, me } = (await get(asha, '/api/leaderboard')).body
    expect(students).toHaveLength(1)
    expect(me.resolved).toBe(1)
    expect(me.badges.map((badge) => badge.earned)).toEqual([true, false, false])
    expect(me.next).toEqual({ name: 'Eco Warrior', remaining: 4 })

    await Issue.updateOne({ _id: issue._id }, { $set: { status: 'in_progress' }, $inc: { reopenCount: 1 } })
    ;({ students, me } = (await get(asha, '/api/leaderboard')).body)
    expect(students).toEqual([])
    expect(me.resolved).toBe(0)
    expect(me.badges.every((badge) => !badge.earned)).toBe(true)
    expect(me.next).toEqual({ name: 'Green Starter', remaining: 1 })
  })

  it('stops at the last badge, lets faculty see their own, and gives staff none', async () => {
    for (let index = 0; index < 10; index += 1) await makeResolved(itLab, daysAgo(3), 5, { reporter: teacher._id })
    const mine = (await get(teacher, '/api/leaderboard')).body
    expect(mine.me.badges.map((badge) => badge.name)).toEqual(['Green Starter', 'Eco Warrior', 'Sustainability Champion'])
    expect(mine.me.badges.every((badge) => badge.earned)).toBe(true)
    expect(mine.me.next).toBeNull()
    expect(mine.students).toEqual([])
    expect((await get(admin, '/api/leaderboard')).body.me).toBeNull()
    expect((await get(itHod, '/api/leaderboard')).body.me).toBeNull()
  })

  it('ranks departments by rate, then speed, then rating, and puts empty ones last', async () => {
    const ece = await makeDepartment('ECE')
    const eee = await makeDepartment('EEE')
    const civil = await makeDepartment('CIVIL')
    const eceLab = await makeLocation(ece)
    const eeeLab = await makeLocation(eee)
    // CSE and ECE fix everything, ECE faster. IT and EEE fix half in the same time, EEE rated higher.
    await makeResolved(cseLab, daysAgo(5), 30)
    await makeResolved(eceLab, daysAgo(5), 10)
    await makeResolved(itLab, daysAgo(5), 10, { rating: { stars: 2 } })
    await makeIssue(itLab)
    await makeResolved(eeeLab, daysAgo(5), 10, { rating: { stars: 5 } })
    await makeIssue(eeeLab)
    await makeResolved(library, daysAgo(5), 1)

    const { departments } = (await get(asha, '/api/leaderboard')).body
    expect(departments.map((item) => [item.rank, item.department.code])).toEqual([
      [1, 'ECE'],
      [2, 'CSE'],
      [3, 'EEE'],
      [4, 'IT'],
      [5, 'CIVIL'],
    ])
    expect(departments[3]).toMatchObject({ total: 2, resolved: 1, resolutionRate: 0.5, averageResolutionHours: 10, averageRating: 2 })
    expect(departments[4]).toMatchObject({
      total: 0,
      resolved: 0,
      resolutionRate: null,
      averageResolutionHours: null,
      averageRating: null,
    })
    await Location.deleteMany({ _id: { $in: [eceLab._id, eeeLab._id] } })
    await Department.deleteMany({ _id: { $in: [ece._id, eee._id, civil._id] } })
  })
})

describe('insights', () => {
  const insightsFor = async (user) => (await get(user, '/api/insights')).body.items
  const find = (items, id) => items.find((item) => item.id === id)

  it('stays quiet when there is nothing to say', async () => {
    expect(await insightsFor(admin)).toEqual([])
    await makeIssue(itLab)
    await makeIssue(itLab)
    expect(await insightsFor(admin)).toEqual([])
  })

  it('suggests an inspection after three reports of one kind at one place', async () => {
    await makeIssue(itLab)
    await makeIssue(itLab)
    await makeResolved(itLab, daysAgo(8), 5)
    // Older, elsewhere, another category or hidden: none of these belong to the count.
    await makeIssue(itLab, { createdAt: daysAgo(31) })
    await makeIssue(itCorridor)
    await makeIssue(itLab, { category: 'waste' })
    await makeIssue(itLab, { hidden: { by: itHod._id, kind: 'spam', reason: 'Not real' } })

    const insight = find(await insightsFor(itHod), `repeat-${itLab._id}-water`)
    expect(insight).toMatchObject({
      tone: 'advice',
      category: 'water',
      title: '3 water leakage reports at IT Block, 2nd floor, Lab 2 in 30 days',
      action: 'Ask for a plumbing inspection here.',
      link: `/manage/queue?location=${itLab._id}&category=water`,
    })
    expect(insight.detail).toContain('2 of them are still open.')
    expect(insight.weight).toBeUndefined()
    expect(find(await insightsFor(cseHod), insight.id)).toBeUndefined()
  })

  it('gives every category its own action and marks a high-severity repeat as urgent', async () => {
    const actions = new Set()
    for (const category of ['water', 'electricity', 'waste', 'green', 'other']) {
      for (let index = 0; index < 3; index += 1) {
        await makeIssue(cseLab, { category, severity: category === 'electricity' ? 'high' : 'low' })
      }
    }
    const items = (await insightsFor(cseHod)).filter((item) => item.id.startsWith('repeat-'))
    for (const item of items) actions.add(item.action)
    expect(items).toHaveLength(5)
    expect(actions.size).toBe(5)
    expect(items[0]).toMatchObject({ tone: 'urgent', category: 'electricity' })
    expect(items[0].detail).toContain('All of them are still open.')
  })

  it('asks for a quality check when repairs at one place are reopened twice', async () => {
    await makeIssue(itLab, { reopenCount: 1 })
    expect(find(await insightsFor(itHod), `reopened-${itLab._id}`)).toBeUndefined()
    await makeIssue(itLab, { reopenCount: 1, category: 'other' })
    const insight = find(await insightsFor(itHod), `reopened-${itLab._id}`)
    expect(insight.title).toBe('Repairs at IT Block, 2nd floor, Lab 2 were reopened 2 times')
    expect(insight.detail).toContain('2 issues')
    expect(insight.link).toBe(`/manage/queue?location=${itLab._id}`)
  })

  it('puts late issues first, with wording that fits the count and the reader', async () => {
    const oldest = await makeIssue(itLab, { dueAt: daysAgo(3) })
    let [first] = await insightsFor(itHod)
    expect(first).toMatchObject({ id: 'overdue', tone: 'urgent', title: '1 issue is past its time limit' })
    expect(first.detail).toBe(`${oldest.code} is 3 days late.`)

    await makeIssue(itLab, { dueAt: daysAgo(1), category: 'waste' })
    await makeIssue(cseLab, { dueAt: daysAgo(1) })
    await makeResolved(cseLab, daysAgo(9), 1, { dueAt: daysAgo(8) })
    ;[first] = await insightsFor(admin)
    expect(first.title).toBe('3 issues are past their time limit')
    expect(first.detail).toBe(`The oldest is ${oldest.code}, 3 days late. By department: IT 2, CSE 1.`)
    expect(first.action).toContain('Ask the IT HOD')
    expect(first.link).toBe('/manage/queue?overdue=1&sort=oldest')
  })

  it('tells the campus admin to act directly on late issues in common areas', async () => {
    await makeIssue(library, { dueAt: daysAgo(1) })
    const [first] = await insightsFor(admin)
    expect(first.detail).toContain('It belongs to Common areas.')
    expect(first.action).toContain('Start work on the oldest one today')
  })

  it('notices a category that is up by half, but not on a campus with no history', async () => {
    for (const location of [itLab, itCorridor, itLab]) await makeIssue(location, { category: 'electricity' })
    expect(find(await insightsFor(itHod), 'rising-electricity')).toBeUndefined()

    await makeIssue(itLab, { category: 'electricity', createdAt: daysAgo(40) })
    await makeIssue(itLab, { category: 'electricity', createdAt: daysAgo(50) })
    const insight = find(await insightsFor(itHod), 'rising-electricity')
    expect(insight.title).toBe('Electricity wastage reports are going up')
    expect(insight.detail).toBe('3 in the last 30 days, 2 in the 30 days before.')
    expect(insight.link).toMatch(/^\/manage\/queue\?category=electricity&from=\d{4}-\d{2}-\d{2}&sort=newest$/)

    await makeIssue(itLab, { category: 'electricity', createdAt: daysAgo(45) })
    expect(find(await insightsFor(itHod), 'rising-electricity')).toBeUndefined()
  })

  it('flags a low average rating only after three ratings', async () => {
    await makeResolved(itLab, daysAgo(5), 5, { rating: { stars: 2 } })
    await makeResolved(itCorridor, daysAgo(5), 5, { rating: { stars: 2 } })
    expect(find(await insightsFor(admin), `rating-${it_._id}`)).toBeUndefined()
    await makeResolved(itLab, daysAgo(5), 5, { rating: { stars: 3 } })
    const forAdmin = find(await insightsFor(admin), `rating-${it_._id}`)
    expect(forAdmin.title).toBe('Repairs in IT department are rated 2.3 out of 5')
    expect(forAdmin.detail).toContain('3 ratings')
    expect(forAdmin.link).toContain(`department=${it_._id}`)
    expect(find(await insightsFor(itHod), `rating-${it_._id}`).link).not.toContain('department=')
    expect(find(await insightsFor(cseHod), `rating-${it_._id}`)).toBeUndefined()
  })

  it('reports good news once, last, and only when repairs really got faster', async () => {
    for (const day of [36, 38, 41]) await makeResolved(itLab, daysAgo(day), 40)
    for (const day of [4, 6, 9]) await makeResolved(cseLab, daysAgo(day), 39)
    expect(find(await insightsFor(admin), 'improved-repair-time')).toBeUndefined()

    await Issue.deleteMany({ location: cseLab._id })
    for (const day of [4, 6, 9]) await makeResolved(cseLab, daysAgo(day), 10, { category: 'waste' })
    await makeIssue(itLab, { dueAt: daysAgo(1) })
    const items = await insightsFor(admin)
    expect(items.at(-1)).toMatchObject({
      id: 'improved-repair-time',
      tone: 'good',
      title: 'Repairs are faster: 10 hours on average, down from 40 hours',
      detail: 'Based on 3 repairs in the last 30 days and 3 in the 30 days before.',
    })
    expect(items.filter((item) => item.tone === 'good')).toHaveLength(1)
    expect(items[0].tone).toBe('urgent')
  })

  it('reports a category that dropped by half when repair times did not improve', async () => {
    for (const day of [35, 40, 45, 50]) await makeIssue(itLab, { createdAt: daysAgo(day), category: 'green' })
    await makeIssue(itLab, { category: 'green' })
    const insight = find(await insightsFor(itHod), 'improved-green')
    expect(insight.detail).toBe('1 in the last 30 days, 4 in the 30 days before.')
  })

  it('accepts a fixed time, so results do not depend on the clock', async () => {
    const issue = await makeIssue(itLab, { dueAt: new Date('2026-01-02T00:00:00Z') })
    const [insight] = await getInsights(admin, { now: new Date('2026-01-02T05:00:00Z') })
    expect(insight.detail).toBe(`${issue.code} is 5 hours late. It belongs to IT department.`)
  })
})

describe('public data', () => {
  it('counts open issues for every block without a login', async () => {
    await makeIssue(itLab, { priority: 4 })
    await makeIssue(itCorridor, { status: 'in_progress', priority: 3 })
    await makeIssue(cseLab, { severity: 'high', priority: 5 })
    await makeResolved(cseLab, daysAgo(2), 5, { severity: 'high', priority: 50 })
    await makeIssue(itLab, { priority: 99, hidden: { by: itHod._id, kind: 'spam', reason: 'Not real' } })

    const { status, body } = await get(null, '/api/public/map')
    expect(status).toBe(200)
    expect(body.totals).toEqual({ open: 3, resolved: 1 })
    expect(body.blocks.map((item) => [item.department.code, item.block, item.open, item.priority, item.high])).toEqual([
      ['CSE', 'CSE Block', 1, 5, true],
      ['IT', 'IT Block', 2, 7, false],
      ['COMMON', 'Library', 0, 0, false],
    ])
  })

  it('marks a block with a late issue, and keeps a switched-off place while it has open issues', async () => {
    const old = await makeLocation(common, { block: 'Old gate', floor: 'Ground floor', name: 'Gate', active: false })
    expect((await get(null, '/api/public/map')).body.blocks.some((item) => item.block === 'Old gate')).toBe(false)
    await makeIssue(old, { dueAt: daysAgo(1) })
    const block = (await get(null, '/api/public/map')).body.blocks.find((item) => item.block === 'Old gate')
    expect(block).toMatchObject({ open: 1, high: true })
    await Location.deleteOne({ _id: old._id })
  })

  it('reveals no person, no issue and no description', async () => {
    const issue = await makeIssue(itLab)
    const text = JSON.stringify((await get(null, '/api/public/map')).body) + JSON.stringify((await get(null, '/api/public/options')).body)
    for (const secret of [String(issue._id), issue.code, issue.description, asha.name, asha.email, asha.mobile, itHod.name, String(itHod._id)]) {
      expect(text).not.toContain(secret)
    }
    const { blocks } = (await get(null, '/api/public/map')).body
    expect(Object.keys(blocks[0]).sort()).toEqual(['block', 'department', 'high', 'open', 'priority'])
    expect(Object.keys(blocks[0].department).sort()).toEqual(['code', 'id', 'isCommonArea', 'name'])
  })

  it('offers sign-up departments without the common areas', async () => {
    const { status, body } = await get(null, '/api/public/options')
    expect(status).toBe(200)
    expect(body.departments.map((item) => item.code)).toEqual(['CSE', 'IT'])
    expect(body.securityPhone).toBeNull()
    expect(body.twoFactor).toBe(false)
  })
})
