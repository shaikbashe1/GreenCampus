// Checks that an uploaded photo really is a college or faculty ID card, and that it carries the
// college name, the person's name and the roll or registration number they typed.
//
// Two engines, tried in this order:
//   1. Gemini, when GEMINI_API_KEY is set. The card image is sent to Google's API. Nothing else leaves here.
//   2. Local OCR with tesseract.js, which runs offline from the language data in node_modules.
// If neither can run, the answer is `ok: true, engine: 'unchecked'`, so nobody is blocked by our own
// trouble. The HOD still reviews every card by eye before approving an account.
//
// Privacy: the image and the text read from it are never logged, never written to disk and never put in a
// message that reaches anyone but the person who uploaded it.
import path from 'node:path'
import { createRequire } from 'node:module'
import sharp from 'sharp'
import { config } from '../config.js'

const require = createRequire(import.meta.url)

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const GEMINI_TIMEOUT_MS = 15_000
const OCR_TIMEOUT_MS = 20_000

// ---- Reading the words on the card ----

const COLLEGE_WORDS =
  /\b(college|institute|institution|university|vidya|vidyalaya|polytechnic|school|academy|engineering|technology|campus)\b/i

// Enough words that a photo of a tap, or a blurred card, is turned away rather than guessed at.
const CARD_WORDS = /\b(identity|identification|id\s*card|student|faculty|staff|roll|regd?|register(ed)?|admission|valid|issued)\b/i

const TITLES = new Set(['DR', 'MR', 'MRS', 'MS', 'MISS', 'PROF', 'SHRI', 'SRI', 'SMT', 'KUM', 'KUMARI'])

// OCR reads a card in whatever light it was photographed in, so these pairs get mixed up often.
const CONFUSABLE = { O: '0', Q: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' }

const squash = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

// Letters and digits only, with the usual look-alikes folded together, so a typed "22SAMPLE0501" and a
// misread "22SAMPLE0S01" land close enough to compare.
const foldNumber = (value) =>
  String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/[OQILSBZG]/g, (letter) => CONFUSABLE[letter])

const foldLetters = (value) =>
  String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// The smallest number of edits between `pattern` and any run of characters inside `text`.
// Used instead of a plain "contains", because one misread character should not turn a real card away.
function distanceInside(text, pattern) {
  const width = text.length
  const height = pattern.length
  if (height === 0 || width === 0) return Number.POSITIVE_INFINITY
  // Row 0 is all zeros: the pattern may start anywhere in the text at no cost.
  let previous = new Array(width + 1).fill(0)
  let current = new Array(width + 1).fill(0)
  for (let row = 1; row <= height; row += 1) {
    current[0] = row
    for (let column = 1; column <= width; column += 1) {
      const swap = pattern[row - 1] === text[column - 1] ? 0 : 1
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + swap)
    }
    const spare = previous
    previous = current
    current = spare
  }
  return Math.min(...previous)
}

// How far off a reading may be before we stop believing it is the same number or word.
const numberTolerance = (length) => (length <= 6 ? 0 : Math.max(1, Math.floor(length / 6)))
const wordTolerance = (length) => (length <= 4 ? 0 : Math.max(1, Math.floor(length / 5)))

export function numberOnCard(cardText, typed) {
  const wanted = foldNumber(typed)
  if (wanted.length < 2) return false
  return distanceInside(foldNumber(cardText), wanted) <= numberTolerance(wanted.length)
}

// People type "Ravi Kumar" for a card that reads "KUMAR RAVI TEJA", so every word of three letters or
// more has to appear somewhere, in any order. Initials and titles are ignored.
export function nameOnCard(cardText, typed) {
  const haystack = foldLetters(cardText)
  const words = foldLetters(typed)
    .split(' ')
    .filter((word) => word.length >= 3 && !TITLES.has(word))
  if (words.length === 0 || haystack.length === 0) return false
  return words.every((word) => distanceInside(haystack, word) <= wordTolerance(word.length))
}

// ---- Pulling out what to show the person ----

const lineWith = (text, pattern) =>
  text
    .split(/\r?\n/)
    .map(squash)
    .find((line) => line.length > 2 && pattern.test(line)) ?? null

const after = (line, label) => {
  const match = line?.match(new RegExp(`${label}[^A-Za-z0-9]{0,6}(.+)$`, 'i'))
  return match ? squash(match[1]) : null
}

// What the card appears to say, for the person to confirm at a glance. Shown to nobody else.
function readDetails(text, fields = {}) {
  const collegeLine = lineWith(text, COLLEGE_WORDS)
  const nameLine = lineWith(text, /\bname\b/i)
  const numberLine = lineWith(text, /\b(roll|regd?|register|id)\b/i)
  return {
    college: squash(fields.college) || (collegeLine ? collegeLine.slice(0, 90) : null),
    name: squash(fields.name) || after(nameLine, 'name'),
    idNumber: squash(fields.idNumber) || after(numberLine, '(?:roll|regd?|register(?:ed)?|id)\\s*(?:no\\.?|number)?'),
  }
}

// ---- Engine 1: Gemini ----

// Tests put their own function here so nothing reaches the network.
let callGemini = null
export const setGeminiCaller = (caller) => {
  callGemini = caller
}

const PROMPT = `You are looking at a photo uploaded to a college sustainability app. Read it carefully.

Answer ONLY with JSON shaped like this:
{"isIdCard": true, "readable": true, "college": "", "name": "", "idNumber": "", "allText": ""}

isIdCard: true only if this is a photograph or scan of an identity card issued by a college, university,
school or similar institution to a student or a member of staff. It is false for any other photo, for a
screenshot, for a different document such as a certificate or a marksheet, and for a blank image.
readable: true only if the printed text is sharp enough to read.
college: the institution name printed on the card, exactly as printed, or "" if none is printed.
name: the person's name printed on the card, exactly as printed, or "" if none is printed.
idNumber: the roll number, registration number, admission number or employee ID printed on the card, or "".
allText: every piece of text you can read on the card, in reading order, separated by newlines.

Report only what you can actually see. Never guess a value and never invent text.`

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isIdCard: { type: 'BOOLEAN' },
    readable: { type: 'BOOLEAN' },
    college: { type: 'STRING' },
    name: { type: 'STRING' },
    idNumber: { type: 'STRING' },
    allText: { type: 'STRING' },
  },
  required: ['isIdCard', 'readable', 'college', 'name', 'idNumber', 'allText'],
}

async function askGemini(jpeg) {
  if (callGemini) return callGemini(jpeg)
  const key = config.gemini?.apiKey
  if (!key) return null

  const body = (withSchema) => ({
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: jpeg.toString('base64') } }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      ...(withSchema ? { responseSchema: RESPONSE_SCHEMA } : {}),
    },
  })

  const send = (withSchema) =>
    fetch(`${GEMINI_URL}/${encodeURIComponent(config.gemini.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body(withSchema)),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    })

  let response = await send(true)
  // Versions of the API disagree about responseSchema, so try once more without it.
  if (response.status === 400) response = await send(false)
  if (!response.ok) throw new Error(`Gemini answered ${response.status}`)

  const answer = await response.json()
  const text = answer?.candidates?.[0]?.content?.parts?.map((part) => part.text).join('') ?? ''
  const parsed = JSON.parse(text)
  return {
    isIdCard: parsed.isIdCard === true,
    readable: parsed.readable !== false,
    text: [parsed.allText, parsed.college, parsed.name, parsed.idNumber].filter(Boolean).join('\n'),
    fields: { college: parsed.college, name: parsed.name, idNumber: parsed.idNumber },
  }
}

// ---- Engine 2: local OCR ----

let workerPromise = null
let queue = Promise.resolve()

// One worker, started once and reused. tesseract.js handles a single job at a time, so calls queue up.
function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM, PSM } = require('tesseract.js')
      const langPath = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0')
      const worker = await createWorker('eng', OEM.LSTM_ONLY, {
        langPath,
        // Everything needed is already on disk, so nothing is fetched while someone is signing up.
        cacheMethod: 'none',
        gzip: true,
        logger: () => {},
        errorHandler: () => {},
      })
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
      return worker
    })().catch((error) => {
      workerPromise = null
      throw error
    })
  }
  return workerPromise
}

// Frees the worker. Call it when the server stops and at the end of a test run.
export async function closeIdCardCheck() {
  const pending = workerPromise
  workerPromise = null
  if (!pending) return
  const worker = await pending.catch(() => null)
  await worker?.terminate().catch(() => {})
}

async function readWithOcr(jpeg) {
  const flat = await sharp(jpeg)
    .greyscale()
    .normalise()
    // A small photo reads badly, so give the recogniser more to work with.
    .resize({ width: 1800, withoutEnlargement: true })
    .png()
    .toBuffer()

  const job = async () => {
    const worker = await getWorker()
    const { data } = await worker.recognize(flat)
    return { text: data.text ?? '' }
  }
  // Each call waits for the one before it, so two sign-ups at once cannot interleave.
  const run = queue.then(job, job)
  queue = run.then(
    () => {},
    () => {},
  )

  let timer
  const result = await Promise.race([
    run,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve('timeout'), OCR_TIMEOUT_MS)
    }),
  ])
  clearTimeout(timer)
  if (result === 'timeout') {
    // The worker is still busy with a photo we have given up on, so start again with a fresh one.
    await closeIdCardCheck()
    throw new Error('Reading the card took too long')
  }
  return { isIdCard: null, readable: true, text: result.text, fields: {} }
}

// ---- Deciding ----

const TOO_LITTLE_TEXT = 12

function judge(reading, { name, idNumber }, engine) {
  const text = reading.text ?? ''
  const found = readDetails(text, reading.fields)
  const refuse = (reason) => ({ ok: false, engine, found, reason })

  if (reading.isIdCard === false) {
    return refuse('This does not look like a college ID card. Upload a photo of the card itself, not of something else.')
  }
  if (reading.readable === false || squash(text).length < TOO_LITTLE_TEXT) {
    return refuse('We could not read any text on this photo. Take it again in good light, with the card flat and filling the frame.')
  }
  // With OCR there is no opinion about what the photo shows, so the words on it have to say so.
  if (reading.isIdCard === null && !CARD_WORDS.test(text) && !COLLEGE_WORDS.test(text)) {
    return refuse('This does not look like a college ID card. Upload a photo of the card itself, not of something else.')
  }
  if (!COLLEGE_WORDS.test(text) && !squash(reading.fields?.college)) {
    return refuse('We could not find your college or institution name on this card. Take the photo again so the whole card is in view.')
  }
  if (!nameOnCard(text, name)) {
    return refuse(`We could not find "${squash(name)}" on this card. Upload a clearer photo, or check that the name you typed matches the card.`)
  }
  if (!numberOnCard(text, idNumber)) {
    const label = String(idNumber ?? '').match(/^\d/) ? 'roll number' : 'number'
    return refuse(
      `We could not find your ${label} on this card. Upload a clearer photo of the side that shows it, or check the ${label} you typed.`,
    )
  }
  return { ok: true, engine, found, note: 'The card shows your name and number.' }
}

const unchecked = (note) => ({ ok: true, engine: 'unchecked', found: { college: null, name: null, idNumber: null }, note })

/**
 * Looks at an ID card photo that has already been decoded and re-encoded as JPEG.
 * Never throws for a bad photo: one we will not take comes back as `ok: false` with a reason.
 */
export async function checkIdCard(jpegBuffer, { name, idNumber, role } = {}) {
  if (!Buffer.isBuffer(jpegBuffer) || jpegBuffer.length === 0) {
    return {
      ok: false,
      engine: 'none',
      found: { college: null, name: null, idNumber: null },
      reason: 'We could not read that photo. Choose a JPG or PNG image of your ID card.',
    }
  }
  if (!squash(name) || !squash(idNumber)) {
    return unchecked('There was nothing to compare the card with, so it was not checked.')
  }

  for (const [engine, read] of [
    ['gemini', askGemini],
    ['ocr', readWithOcr],
  ]) {
    let reading
    try {
      reading = await read(jpegBuffer, { role })
    } catch {
      // This engine could not run: no key, no network, out of quota, or unreadable language data.
      // Deliberately silent, because anything it carries may describe a private document.
      continue
    }
    if (!reading) continue
    return judge(reading, { name, idNumber }, engine)
  }
  return unchecked('We could not check this card automatically, so your department will check it by eye.')
}
