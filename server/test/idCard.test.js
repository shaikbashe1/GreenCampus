import sharp from 'sharp'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { checkIdCard, closeIdCardCheck, nameOnCard, numberOnCard, setGeminiCaller } from '../src/services/idCardCheck.js'

// Every card here is invented. "Sample Institute of Technology" is not a real college, and no name or
// number below belongs to a real person.
const COLLEGE = 'SAMPLE INSTITUTE OF TECHNOLOGY'

async function cardImage({ college = COLLEGE, name = 'ANJALI SAMPLE RAO', number = '22SAMPLE0501', label = 'Roll No' } = {}) {
  const svg = `<svg width="1000" height="620" xmlns="http://www.w3.org/2000/svg">
    <rect width="1000" height="620" fill="#ffffff"/>
    <text x="40" y="80" font-family="Arial" font-size="40" font-weight="bold">${college}</text>
    <text x="40" y="150" font-family="Arial" font-size="34">STUDENT IDENTITY CARD</text>
    <text x="40" y="260" font-family="Arial" font-size="44">Name: ${name}</text>
    <text x="40" y="340" font-family="Arial" font-size="44">${label}: ${number}</text>
    <text x="40" y="430" font-family="Arial" font-size="32">Valid upto: 2028    SAMPLE</text>
  </svg>`
  return sharp(Buffer.from(svg)).jpeg().toBuffer()
}

// A photo with no text on it at all, standing in for someone uploading a picture of a leaking tap.
const plainPhoto = () =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: '#4f7a52' } })
    .jpeg()
    .toBuffer()

const blankPhoto = () =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: '#ffffff' } })
    .jpeg()
    .toBuffer()

// Stands in for Gemini, so no key and no network are needed.
const geminiReturns = (answer) => setGeminiCaller(async () => answer)
const reading = (extra = {}) => ({
  isIdCard: true,
  readable: true,
  text: `${COLLEGE}\nSTUDENT IDENTITY CARD\nName: ANJALI SAMPLE RAO\nRoll No: 22SAMPLE0501`,
  fields: { college: COLLEGE, name: 'ANJALI SAMPLE RAO', idNumber: '22SAMPLE0501' },
  ...extra,
})

const ANJALI = { name: 'Anjali Rao', idNumber: '22SAMPLE0501', role: 'student' }

afterEach(() => setGeminiCaller(null))
afterAll(closeIdCardCheck)

describe('matching what was typed against what the card says', () => {
  it('finds a name whose words are reordered, shortened or titled', () => {
    const card = 'SAMPLE INSTITUTE\nName: KUMAR RAVI TEJA\nRoll No: 1'
    expect(nameOnCard(card, 'Ravi Kumar')).toBe(true)
    expect(nameOnCard(card, 'RAVI TEJA KUMAR')).toBe(true)
    expect(nameOnCard(card, 'R. Kumar')).toBe(true)
    expect(nameOnCard(card, 'Dr. Ravi Kumar')).toBe(true)
    expect(nameOnCard(card, 'Prof Teja')).toBe(true)
  })

  it('turns away a different person', () => {
    const card = 'Name: KUMAR RAVI TEJA'
    expect(nameOnCard(card, 'Priya Menon')).toBe(false)
    expect(nameOnCard(card, 'Ravi Menon')).toBe(false)
    expect(nameOnCard(card, '')).toBe(false)
  })

  it('reads through the characters OCR mixes up', () => {
    // O/0, I/1, S/5, B/8 misread in turn.
    expect(numberOnCard('Roll No: 22SAMPLE05O1', '22SAMPLE0501')).toBe(true)
    expect(numberOnCard('Roll No: 22SAMPLEO5I1', '22SAMPLE0501')).toBe(true)
    expect(numberOnCard('Reg No: 5AMPLE-B2', 'SAMPLE-82')).toBe(true)
    // The probe's real misreading: one extra character slipped in.
    expect(numberOnCard('Roll No: 22SAMPLE0S501', '22SAMPLE0501')).toBe(true)
    // Spacing and hyphens on the card do not matter.
    expect(numberOnCard('Roll No: 22 SAMPLE 0501', '22SAMPLE0501')).toBe(true)
  })

  it('turns away a different number', () => {
    expect(numberOnCard('Roll No: 22SAMPLE0501', '22SAMPLE9999')).toBe(false)
    expect(numberOnCard('Roll No: 22SAMPLE0501', '')).toBe(false)
  })
})

describe('with Gemini answering', () => {
  it('accepts a card that carries the college, the name and the number', async () => {
    geminiReturns(reading())
    const result = await checkIdCard(await cardImage(), ANJALI)
    expect(result).toMatchObject({ ok: true, engine: 'gemini' })
    expect(result.found).toMatchObject({ college: COLLEGE, name: 'ANJALI SAMPLE RAO', idNumber: '22SAMPLE0501' })
  })

  it('refuses a card belonging to someone else', async () => {
    geminiReturns(reading())
    const result = await checkIdCard(await cardImage(), { ...ANJALI, name: 'Priya Menon' })
    expect(result.ok).toBe(false)
    expect(result.reason).toContain('Priya Menon')
  })

  it('refuses a card with a different number', async () => {
    geminiReturns(reading())
    const result = await checkIdCard(await cardImage(), { ...ANJALI, idNumber: '22SAMPLE9999' })
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/roll number/i)
  })

  it('refuses a photo that is not a card', async () => {
    geminiReturns({ isIdCard: false, readable: true, text: 'a tap', fields: {} })
    const result = await checkIdCard(await plainPhoto(), ANJALI)
    expect(result).toMatchObject({ ok: false, engine: 'gemini' })
    expect(result.reason).toMatch(/does not look like a college ID card/i)
  })

  it('refuses a card too blurred to read', async () => {
    geminiReturns({ isIdCard: true, readable: false, text: '', fields: {} })
    const result = await checkIdCard(await cardImage(), ANJALI)
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/could not read any text/i)
  })

  it('refuses a card with no college name on it', async () => {
    geminiReturns({
      isIdCard: true,
      readable: true,
      text: 'Name: ANJALI SAMPLE RAO\nRoll No: 22SAMPLE0501',
      fields: { college: '', name: 'ANJALI SAMPLE RAO', idNumber: '22SAMPLE0501' },
    })
    const result = await checkIdCard(await cardImage(), ANJALI)
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/college or institution name/i)
  })

  it('falls back to the local reader when Gemini fails', async () => {
    setGeminiCaller(async () => {
      throw new Error('out of quota')
    })
    const result = await checkIdCard(await cardImage(), ANJALI)
    expect(result).toMatchObject({ ok: true, engine: 'ocr' })
  })
})

describe('with the local reader only', () => {
  it('accepts a real card photo', async () => {
    const result = await checkIdCard(await cardImage(), ANJALI)
    expect(result).toMatchObject({ ok: true, engine: 'ocr' })
    expect(result.found.college).toMatch(/SAMPLE INSTITUTE/i)
  })

  it('accepts a faculty card with a registration number', async () => {
    const image = await cardImage({ name: 'MEERA SAMPLE NAIR', number: 'SAMPLE-FAC-07', label: 'Reg No' })
    const result = await checkIdCard(image, { name: 'Dr. Meera Nair', idNumber: 'SAMPLE-FAC-07', role: 'faculty' })
    expect(result).toMatchObject({ ok: true, engine: 'ocr' })
  })

  it('refuses a card belonging to someone else', async () => {
    const result = await checkIdCard(await cardImage(), { ...ANJALI, name: 'Priya Menon' })
    expect(result).toMatchObject({ ok: false, engine: 'ocr' })
  })

  it('refuses a card with a different number', async () => {
    const result = await checkIdCard(await cardImage(), { ...ANJALI, idNumber: '24SAMPLE7777' })
    expect(result).toMatchObject({ ok: false, engine: 'ocr' })
    expect(result.reason).toMatch(/roll number/i)
  })

  it('refuses a photo with no card in it', async () => {
    const result = await checkIdCard(await plainPhoto(), ANJALI)
    expect(result.ok).toBe(false)
    expect(result.reason).toBeTruthy()
  })

  it('refuses a blank photo', async () => {
    const result = await checkIdCard(await blankPhoto(), ANJALI)
    expect(result.ok).toBe(false)
  })
})

describe('when the check cannot run', () => {
  it('lets the sign-up through rather than blocking it', async () => {
    setGeminiCaller(async () => {
      throw new Error('no key')
    })
    // Standing in for a machine where the local reader is unavailable too.
    const result = await checkIdCard(Buffer.from('not an image at all'), ANJALI)
    expect(result).toMatchObject({ ok: true, engine: 'unchecked' })
    expect(result.note).toBeTruthy()
  })

  it('does not check when there is nothing to compare against', async () => {
    const result = await checkIdCard(await cardImage(), { name: '', idNumber: '' })
    expect(result).toMatchObject({ ok: true, engine: 'unchecked' })
  })

  it('refuses an empty upload', async () => {
    const result = await checkIdCard(Buffer.alloc(0), ANJALI)
    expect(result.ok).toBe(false)
  })
})
