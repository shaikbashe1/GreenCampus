import { Router } from 'express'
import path from 'node:path'
import { config } from '../config.js'
import { conflict, notFound } from '../lib/errors.js'
import { email, mobile, parse, requireId, text, z } from '../lib/validate.js'
import { requireCampusAdmin, requireStaff } from '../middleware/auth.js'
import { uploadFields } from '../middleware/upload.js'
import { Task, TRADES, Worker } from '../models/index.js'
import { audit } from '../services/audit.js'
import { storedPhoto } from '../services/images.js'
import * as tasks from '../services/tasks.js'

const router = Router()

// ---- Workers ----

const workerView = (worker, job) => ({
  id: String(worker._id),
  name: worker.name,
  email: worker.email,
  phone: worker.phone ?? null,
  trade: worker.trade,
  available: worker.available,
  busyWith: job?.issue?.code ?? null,
})

const workerSchema = z.object({
  name: text('a name', 80),
  email,
  phone: mobile,
  trade: z.enum(TRADES, { error: 'Choose the kind of work.' }),
})

router.get('/workers', requireStaff, async (req, res) => {
  const [workers, jobs] = await Promise.all([
    Worker.find().sort({ trade: 1, name: 1 }),
    Task.find({ busy: true }).populate('issue', 'code'),
  ])
  const jobOf = new Map(jobs.map((job) => [String(job.worker), job]))
  res.json({ items: workers.map((worker) => workerView(worker, jobOf.get(String(worker._id)))) })
})

router.post('/workers', requireCampusAdmin, async (req, res) => {
  const form = parse(workerSchema, req.body)
  if (await Worker.exists({ email: form.email })) {
    throw conflict('A worker with this email is already on the list.', { email: 'Already on the list.' })
  }
  const worker = await Worker.create(form)
  await audit(req.user, 'Added worker', `${worker.name} (${worker.trade})`)
  res.status(201).json({ worker: workerView(worker) })
})

router.patch('/workers/:id', requireCampusAdmin, async (req, res) => {
  const id = requireId(req.params.id, 'We could not find that worker.')
  const form = parse(workerSchema.partial().extend({ available: z.boolean().optional() }), req.body)
  const worker = await Worker.findByIdAndUpdate(id, { $set: form }, { returnDocument: 'after', runValidators: true })
  if (!worker) throw notFound('We could not find that worker.')
  res.json({ worker: workerView(worker) })
})

router.delete('/workers/:id', requireCampusAdmin, async (req, res) => {
  const id = requireId(req.params.id, 'We could not find that worker.')
  if (await Task.exists({ worker: id, open: true })) {
    throw conflict('This worker has an open task. Cancel or approve it first.')
  }
  const worker = await Worker.findByIdAndDelete(id)
  if (!worker) throw notFound('We could not find that worker.')
  await audit(req.user, 'Removed worker', `${worker.name} (${worker.trade})`)
  res.json({ ok: true })
})

// ---- Forwarding an issue and checking the work ----

router.get('/issues/:id/task', requireStaff, async (req, res) => res.json(await tasks.taskForIssue(req.params.id, req.user)))

router.post('/issues/:id/assign', requireStaff, async (req, res) => {
  res.status(201).json({ task: await tasks.assignTask(req.params.id, req.user, req.body) })
})

router.post('/issues/:id/task/approve', requireStaff, async (req, res) => {
  await tasks.approveTask(req.params.id, req.user)
  res.json({ ok: true })
})

router.post('/issues/:id/task/send-back', requireStaff, async (req, res) => {
  await tasks.sendBackTask(req.params.id, req.user, req.body)
  res.json({ ok: true })
})

router.post('/issues/:id/task/cancel', requireStaff, async (req, res) => {
  await tasks.cancelTask(req.params.id, req.user)
  res.json({ ok: true })
})

// ---- The worker's private link. No login: the signed token is the key. ----

router.get('/tasks/:token', async (req, res) => res.json({ task: tasks.workerView(await tasks.findByToken(req.params.token)) }))

router.get('/tasks/:token/photos/:index', async (req, res) => {
  const { task, issue } = await tasks.findByToken(req.params.token)
  const url = task.open && !issue.hidden ? issue.beforePhotos[Number(req.params.index)] : null
  if (!url) throw notFound('That photo is not available.')
  if (!url.startsWith('/uploads/')) return res.redirect(url)
  res.set('Cache-Control', 'private, max-age=3600').type('jpeg')
  const data = await storedPhoto(path.basename(url))
  if (data) return res.send(Buffer.from(data))
  return res.sendFile(path.join(config.uploadDir, path.basename(url)))
})

router.post('/tasks/:token/accept', async (req, res) => res.json({ task: await tasks.acceptTask(req.params.token) }))
router.post('/tasks/:token/decline', async (req, res) => res.json({ task: await tasks.declineTask(req.params.token, req.body) }))
router.post('/tasks/:token/start', async (req, res) => res.json({ task: await tasks.startTask(req.params.token) }))
router.post('/tasks/:token/submit', uploadFields({ photos: 3 }), async (req, res) => {
  res.json({ task: await tasks.submitTask(req.params.token, req.body, req.files.photos) })
})

export default router
