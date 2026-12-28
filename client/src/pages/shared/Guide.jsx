import { ArrowDown, Square, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '../../components/ui/index.js'
import { GUIDES } from '../../data/guide.js'
import { speak, stopSpeaking } from '../../lib/speech.js'

export default function Guide() {
  const [params, setParams] = useSearchParams()
  const [lang, setLang] = useState('en')
  const [playing, setPlaying] = useState(null)
  const guide = GUIDES.find((item) => item.id === params.get('role')) ?? GUIDES[0]
  useEffect(() => () => stopSpeaking(), [])

  const read = (index, text) => {
    if (playing === index) {
      stopSpeaking()
      setPlaying(null)
    } else {
      speak(text, lang)
      setPlaying(index)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="About us and user guide">
        GreenCampus is how LBRCE students and faculty report water, electricity, waste and green space problems, and
        follow them until they are fixed. Built by Team T34 for SustainTech Sprint 2K26, supporting Sustainable
        Development Goals 6, 7, 11, 12 and 13.
      </PageHeader>

      {/* The whole journey at a glance. */}
      <ol aria-label="How an issue gets fixed" className="mb-8 flex flex-wrap items-center gap-2">
        {['Student reports', 'HOD forwards', 'Worker fixes', 'HOD approves', 'Student checks'].map((label, index) => (
          <li key={label} className="flex items-center gap-2">
            {index ? <span aria-hidden="true">→</span> : null}
            <span className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface py-1 pr-3 pl-1">
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-leaf font-bold text-on-leaf">{index + 1}</span>
              {label}
            </span>
          </li>
        ))}
      </ol>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {GUIDES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === guide.id}
            onClick={() => {
              stopSpeaking()
              setPlaying(null)
              setParams({ role: item.id }, { replace: true })
            }}
            className={`min-h-11 rounded-xl px-4 font-semibold ${item.id === guide.id ? 'bg-leaf text-on-leaf' : 'border border-line-strong bg-surface'}`}
          >
            {item.title}
          </button>
        ))}
        <button type="button" onClick={() => setLang(lang === 'en' ? 'te' : 'en')} className="ml-auto min-h-11 rounded-xl px-3 font-semibold text-brand underline">
          {lang === 'en' ? 'తెలుగు' : 'English'}
        </button>
      </div>

      <ol className="flex flex-col items-center gap-3">
        {guide.steps.map((step, index) => (
          <li key={`${guide.id}-${step.image}`} className="flex w-full flex-col items-center gap-3">
            {index ? <ArrowDown size={32} className="text-leaf" aria-hidden="true" /> : null}
            <article className="w-full overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="flex items-start gap-3 p-4">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-leaf text-lg font-bold text-on-leaf">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg">{step.title}</h2>
                  <p>{step[lang]}</p>
                </div>
                <button
                  type="button"
                  aria-label={playing === index ? 'Stop reading' : `Read step ${index + 1} aloud`}
                  onClick={() => read(index, step[lang])}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-line-strong"
                >
                  {playing === index ? <Square size={18} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
                </button>
              </div>
              <a href={`/guide/${step.image}.webp`} target="_blank" rel="noreferrer" aria-label="Open the picture larger">
                <img src={`/guide/${step.image}.webp`} alt={`Screen for: ${step.title}. The red circle marks what to press.`} loading="lazy" className="w-full border-t border-line" />
              </a>
            </article>
          </li>
        ))}
      </ol>
    </div>
  )
}
