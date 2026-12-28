import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { EmailOutbox, Issue, Notification, Task, Worker } from '../src/models/index.js'
import { loginAs, makeDepartment, makeLocation, makeUser, sampleImage, startTestApp, stopTestApp } from './helpers.js'

let app, photo, admin, hod, otherHod, student, place, plumber, second
const anyone = () => request(app)

beforeAll(async () => {
  app = await startTestApp()
  photo = await sampleImage()
  const department = await makeDepartment('IT')
  place = await makeLocation(department)
  admin = await loginAs(app, await makeUser('campus_admin'))
  hod = await loginAs(app, await makeUser('hod', department))
  otherHod = await loginAs(app, await makeUser('hod', await makeDepartment('CSE')))
  student = await loginAs(app, await makeUser('student', department, { name: 'Zebulon Quillfeather' }))
  const add = async (name, trade, n) =>
    (await admin.post('/api/workers').send({ name, trade, phone: `900000010${n}`, email: `${name.toLowerCase()}@example.com` })).body.worker
  plumber = await add('Ramesh', 'plumber', 1)
  second = await add('Suresh', 'electrician', 2)
})
afterAll(stopTestApp)

const report = async () =>
  (
    await student
      .post('/api/issues')
      .field('location', String(place._id))
      .field('category', 'water')
      .field('severity', 'medium')
      .field('description', 'Pipe is leaking near the basin')
      .attach('photos', photo, 'a.jpg')
  ).body.issue
const linkOf = (task) => task.link.split('/task/')[1]

describe('forwarding an issue to a worker', () => {
  it('goes from forward to approval and tells everyone along the way', async () => {
    const issue = await report()
    expect((await otherHod.post(`/api/issues/${issue.id}/assign`).send({ workerId: plumber.id })).status).toBe(404)
    expect((await student.post(`/api/issues/${issue.id}/assign`).send({ workerId: plumber.id })).status).toBe(403)

    const sent = await hod.post(`/api/issues/${issue.id}/assign`).send({ workerId: plumber.id, note: 'Carry a spanner' })
    expect(sent.status).toBe(201)
    const token = linkOf(sent.body.task)
    const mail = await EmailOutbox.findOne({ to: 'ramesh@example.com' })
    expect(mail.subject).toContain(issue.code)
    for (const piece of [token, 'Pipe is leaking', 'Carry a spanner', 'Lab 2']) expect(mail.html).toContain(piece)
    expect(mail.attachments).toHaveLength(1)

    // One task per issue, one job per worker.
    expect((await hod.post(`/api/issues/${issue.id}/assign`).send({ workerId: second.id })).status).toBe(409)
    const other = await report()
    expect((await hod.post(`/api/issues/${other.id}/assign`).send({ workerId: plumber.id })).body.error.message).toContain('busy')

    const view = await anyone().get(`/api/tasks/${token}`)
    expect(view.body.task).toMatchObject({ state: 'sent', code: issue.code, note: 'Carry a spanner', photoCount: 1 })
    expect(JSON.stringify(view.body)).not.toContain('Zebulon')
    expect((await anyone().get(`/api/tasks/${token}/photos/0`)).headers['content-type']).toContain('image/jpeg')
    expect((await anyone().get(`/api/tasks/${token.slice(0, -2)}xx`)).status).toBe(404)

    const early = await anyone().post(`/api/tasks/${token}/submit`).field('remark', 'done').attach('photos', photo, 'b.jpg')
    expect(early.status).toBe(409)
    expect((await anyone().post(`/api/tasks/${token}/accept`)).body.task.state).toBe('accepted')
    expect((await anyone().post(`/api/tasks/${token}/start`)).body.task.state).toBe('started')
    expect((await Issue.findById(issue.id)).status).toBe('in_progress')
    expect(await Notification.countDocuments({ text: /started work|Work has started/ })).toBeGreaterThan(1)

    const submit = () => anyone().post(`/api/tasks/${token}/submit`).field('remark', 'Replaced the joint').attach('photos', photo, 'b.jpg')
    expect((await submit()).body.task.state).toBe('submitted')
    expect((await Issue.findById(issue.id)).status).toBe('in_progress')
    expect(await EmailOutbox.countDocuments({ subject: /Work finished/ })).toBeGreaterThan(0)

    expect((await hod.post(`/api/issues/${issue.id}/task/send-back`).send({ reason: 'Still dripping' })).status).toBe(200)
    expect((await anyone().get(`/api/tasks/${token}`)).body.task).toMatchObject({ state: 'started', sendBackReason: 'Still dripping' })
    expect((await submit()).status).toBe(200)

    expect((await hod.post(`/api/issues/${issue.id}/task/approve`)).status).toBe(200)
    expect((await hod.post(`/api/issues/${issue.id}/task/approve`)).status).toBe(409)
    const done = await student.get(`/api/issues/${issue.id}`)
    expect(done.body.issue).toMatchObject({ status: 'resolved', remark: 'Replaced the joint' })
    expect(done.body.issue.afterPhotos).toHaveLength(1)
    expect(await Notification.countDocuments({ text: /is fixed/ })).toBeGreaterThan(0)
    // The worker is free again.
    expect((await hod.post(`/api/issues/${other.id}/assign`).send({ workerId: plumber.id })).status).toBe(201)
  })

  it('frees the worker when they decline, or when the task is cancelled', async () => {
    await Task.updateMany({}, { $set: { open: false, busy: false } })
    const issue = await report()
    const sent = await admin.post(`/api/issues/${issue.id}/assign`).send({ workerId: second.id })
    const token = linkOf(sent.body.task)
    expect((await anyone().post(`/api/tasks/${token}/decline`).send({ reason: 'On leave' })).body.task.state).toBe('declined')
    expect((await hod.get(`/api/issues/${issue.id}/task`)).body.task).toMatchObject({ state: 'declined', declineReason: 'On leave' })
    expect((await admin.post(`/api/issues/${issue.id}/assign`).send({ workerId: second.id })).status).toBe(201)
    expect((await admin.post(`/api/issues/${issue.id}/task/cancel`)).status).toBe(200)
    expect((await admin.get('/api/workers')).body.items.every((worker) => !worker.busyWith)).toBe(true)
  })

  it('lets only the campus admin change the worker list', async () => {
    expect((await hod.post('/api/workers').send({})).status).toBe(403)
    expect((await student.get('/api/workers')).status).toBe(403)
    await Worker.updateOne({ _id: second.id }, { available: false })
    const issue = await report()
    expect((await hod.post(`/api/issues/${issue.id}/assign`).send({ workerId: second.id })).status).toBe(409)
    expect((await admin.delete(`/api/workers/${second.id}`)).status).toBe(200)
  })
})
