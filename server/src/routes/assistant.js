import { Router } from 'express'
import { parse, text, z } from '../lib/validate.js'
import { assistantLimiter } from '../middleware/limits.js'
import { answer } from '../services/assistant.js'

const router = Router()

const schema = z.object({ message: text('a question', 300), lang: z.enum(['en', 'te']).default('en') })

router.post('/', assistantLimiter, async (req, res) => {
  const { message, lang } = parse(schema, req.body)
  res.json(await answer(message, lang))
})

export default router
