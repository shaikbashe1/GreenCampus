import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { config } from '../src/config.js'
import { AuditLog, EmailOutbox, IdDocument, Issue, Notification, User } from '../src/models/index.js'
import { buildIssueFilter, sortFor } from '../src/services/issueFilters.js'
import { makeDepartment, makeLocation, makeUser, startTestApp, stopTestApp } from './helpers.js'

const DAY = 24 * 60 * 60 * 1000
const TOTAL = 1200
const OPEN_EVERY = 12
const NEWEST_FIRST = { createdAt: -1, _id: -1 }
const now = Date.now()
const id = () => new mongoose.Types.ObjectId()

let app, admin, hod, student

beforeAll(async () => {
  app = await startTestApp()
  const departments = [await makeDepartment('CSE'), await makeDepartment('IT')]
  const places = []
  for (const department of departments) {
    for (const name of ['Lab 1', 'Lab 2']) places.push(await makeLocation(department, { name }))
  }
  admin = await makeUser('campus_admin')
  hod = await makeUser('hod', departments[1])
  student = await makeUser('student', departments[0])
  const others = Array.from({ length: 200 }, (_, index) => ({
    _id: id(),
    name: `Person ${index % 20}`,
    email: `extra${index}@example.com`,
    role: 'student',
    department: departments[index % 2]._id,
    accountStatus: 'active',
    sessionVersion: 0,
    createdAt: new Date(now - DAY),
    updatedAt: new Date(now - DAY),
  }))
  await User.collection.insertMany(others)

  // Mostly old, finished work. Only a few times and priorities, so nearly every issue ties with many others.
  await Issue.collection.insertMany(
    Array.from({ length: TOTAL }, (_, index) => {
      const place = places[index % places.length]
      const open = index % OPEN_EVERY === 0 || index % OPEN_EVERY === 1
      const createdAt = new Date(now - (1 + (index % 10) * 30) * DAY)
      return {
        _id: id(),
        code: `GC-${String(index + 1).padStart(4, '0')}`,
        reporter: index % 20 === 0 ? student._id : others[index % others.length]._id,
        department: place.department,
        location: place._id,
        category: ['water', 'electricity', 'waste'][index % 3],
        severity: 'low',
        description: 'Sample problem',
        beforePhotos: ['/uploads/sample.jpg'],
        afterPhotos: [],
        status: open ? 'pending' : 'resolved',
        supporters: [],
        verifiers: [],
        priority: index % 4,
        reopenCount: 0,
        dueAt: new Date(createdAt.getTime() + 7 * DAY),
        ...(open ? {} : { resolvedAt: new Date(createdAt.getTime() + DAY / 2) }),
        hidden: null,
        history: [],
        createdAt,
        updatedAt: createdAt,
      }
    }),
  )
  const many = (make) => Array.from({ length: 300 }, (_, index) => ({ _id: id(), createdAt: new Date(now - (index % 5) * DAY), ...make(index) }))
  await Notification.collection.insertMany(many((index) => ({ user: index % 3 ? admin._id : student._id, text: 'Sample', link: '/home', ...(index % 2 ? { readAt: new Date() } : {}) })))
  await AuditLog.collection.insertMany(many(() => ({ actorName: 'Admin', action: 'Changed place', target: 'Sample' })))
  await EmailOutbox.collection.insertMany(many((index) => ({ to: 'a@example.com', subject: 'Sample', html: 'x', attempts: 1, attachments: [], state: index % 10 ? 'sent' : 'failed' })))
})
afterAll(stopTestApp)

// Every stage name in a query plan, whichever engine made it.
const stages = (node) =>
  node && typeof node === 'object'
    ? [...(typeof node.stage === 'string' ? [node.stage] : []), ...Object.values(node).flatMap(stages)]
    : []

it('answers the lists people open most from an index, without sorting in memory', async () => {
  // Wrapped in an object, because awaiting a Mongoose query runs it.
  const queue = async (query, user) => ({
    query: Issue.find(await buildIssueFilter(query, user)).sort(sortFor(query, user)).limit(20),
  })
  const open = { $ne: 'resolved' }
  // sorts: true where the matches are always few, so a small sort costs nothing.
  const checks = [
    ['campus queue', () => queue({}, admin)],
    ['campus queue, open', () => queue({ status: 'open' }, admin)],
    ['HOD queue', () => queue({}, hod)],
    ['HOD queue, open', () => queue({ status: 'open' }, hod)],
    ['newest first', () => queue({}, student)],
    ['oldest first', () => queue({ sort: 'oldest' }, admin)],
    ['my reports', () => ({ query: Issue.find({ hidden: null, reporter: student._id }).sort(NEWEST_FIRST).limit(20) })],
    ['recently resolved', () => ({ query: Issue.find({ hidden: null, status: 'resolved', resolvedAt: { $gte: new Date(now - 20 * DAY) } }) }), { docs: TOTAL / 8 }],
    ['overdue job', () => ({ query: Issue.find({ hidden: null, status: open, dueAt: { $lt: new Date() }, escalatedAt: null }).sort({ dueAt: 1 }) }), { sorts: true, docs: TOTAL / 5 }],
    ['notifications', () => ({ query: Notification.find({ user: admin._id }).sort(NEWEST_FIRST).limit(40) }), { docs: 40 }],
    ['audit log', () => ({ query: AuditLog.find().sort(NEWEST_FIRST).limit(20) })],
    ['outbox', () => ({ query: EmailOutbox.find().sort(NEWEST_FIRST).limit(20) })],
    ['outbox, failed', () => ({ query: EmailOutbox.find({ state: 'failed' }).sort(NEWEST_FIRST).limit(20) })],
    ['people by name', () => ({ query: User.find().sort({ name: 1, _id: 1 }).limit(20) })],
    ['who has an ID card', () => ({ query: IdDocument.find({ user: { $in: [student._id] } }).select({ user: 1, _id: 0 }) }), { docs: 0 }],
  ]
  const problems = []
  for (const [name, build, { sorts = false, docs = 60 } = {}] of checks) {
    const { query } = await build()
    const { queryPlanner, executionStats } = await query.explain('executionStats')
    const used = stages(queryPlanner.winningPlan)
    const read = executionStats.totalDocsExamined
    if (used.includes('COLLSCAN')) problems.push(`${name}: reads the whole collection (${read} documents)`)
    else if (!sorts && used.includes('SORT')) problems.push(`${name}: sorts in memory (${read} documents)`)
    else if (read > docs) problems.push(`${name}: reads ${read} documents, expected at most ${docs}`)
  }
  expect(problems).toEqual([])
})

it('shows every issue exactly once across pages, even when most of them tie', async () => {
  const session = jwt.sign({ sub: String(admin._id), v: 0 }, config.jwtSecret, { expiresIn: '1h' })
  const allIds = async (path, limit) => {
    const seen = []
    let pages = 1
    for (let page = 1; page <= pages; page += 1) {
      const response = await request(app).get(`${path}page=${page}&limit=${limit}`).set('Cookie', `gc_session=${session}`)
      expect(response.status).toBe(200)
      pages = response.body.pages
      seen.push(...response.body.items.map((item) => item.id))
    }
    return seen
  }
  for (const sort of ['priority', 'newest', 'oldest']) {
    const seen = await allIds(`/api/issues?sort=${sort}&`, 100)
    expect(seen).toHaveLength(TOTAL)
    expect(new Set(seen).size).toBe(TOTAL)
  }
  for (const path of ['/api/admin/audit?', '/api/admin/outbox?']) {
    const seen = await allIds(path, 50)
    expect(seen).toHaveLength(300)
    expect(new Set(seen).size).toBe(300)
  }
})
