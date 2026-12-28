import { MessageCircle, Mic, Send, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { api } from '../../lib/api.js'
import { speak, stopSpeaking } from '../../lib/speech.js'

const Recognition = typeof window === 'undefined' ? null : (window.SpeechRecognition ?? window.webkitSpeechRecognition)

const HELLO = {
  en: 'Hello! Ask me how to use GreenCampus. You can type or press the microphone.',
  te: 'నమస్తే! GreenCampus ఎలా వాడాలో అడగండి. Type చేయండి లేదా microphone నొక్కండి.',
}

export function Assistant() {
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState('en')
  const [voice, setVoice] = useState(true)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState('')
  const recognition = useRef(null)
  const end = useRef(null)
  const { pathname } = useLocation()

  // Braces matter: newer browsers return a promise here, which React would mistake for a clean-up.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages, open])
  useEffect(() => () => stopSpeaking(), [])

  // Workers opening their task link need no helper in the way.
  if (pathname.startsWith('/task/')) return null

  const close = () => {
    recognition.current?.abort()
    stopSpeaking()
    setOpen(false)
  }

  const ask = async (question) => {
    const message = question.trim()
    if (!message || busy) return
    setInput('')
    setProblem('')
    setMessages((list) => [...list, { mine: true, text: message }])
    setBusy(true)
    try {
      const { reply, link, source } = await api('/assistant', { method: 'POST', body: { message, lang } })
      setMessages((list) => [...list, { text: reply, link, source }])
      if (voice) speak(reply, lang)
    } catch (error) {
      setProblem(error.message)
    } finally {
      setBusy(false)
    }
  }

  const listen = () => {
    if (listening) return recognition.current?.stop()
    stopSpeaking()
    setProblem('')
    const session = new Recognition()
    session.lang = lang === 'te' ? 'te-IN' : 'en-IN'
    session.onresult = (event) => ask(event.results[0][0].transcript)
    session.onerror = (event) =>
      setProblem(event.error === 'not-allowed' ? 'Allow the microphone in your browser, then try again.' : 'I did not catch that. Try again.')
    session.onend = () => setListening(false)
    recognition.current = session
    session.start()
    setListening(true)
  }

  const position = 'no-print fixed right-4 bottom-24 z-40 lg:right-6 lg:bottom-6'
  if (!open) {
    return (
      <button
        type="button"
        aria-label="Open the help assistant"
        onClick={() => setOpen(true)}
        className={`${position} inline-flex size-14 items-center justify-center rounded-full bg-leaf text-on-leaf shadow-lg`}
      >
        <MessageCircle size={26} aria-hidden="true" />
      </button>
    )
  }

  const icon = 'inline-flex size-11 shrink-0 items-center justify-center rounded-lg'
  return (
    <section
      aria-label="Help assistant"
      onKeyDown={(event) => event.key === 'Escape' && close()}
      className={`${position} flex max-h-[70dvh] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-2xl border border-line-strong bg-surface shadow-xl`}
    >
      <header className="flex items-center gap-1 border-b border-line py-1 pr-1 pl-4">
        <h2 className="flex-1 text-base">Help assistant</h2>
        <button type="button" onClick={() => setLang(lang === 'en' ? 'te' : 'en')} className="min-h-11 rounded-lg px-3 font-semibold text-brand">
          {lang === 'en' ? 'తెలుగు' : 'English'}
        </button>
        <button
          type="button"
          aria-label={voice ? 'Turn voice answers off' : 'Turn voice answers on'}
          onClick={() => {
            stopSpeaking()
            setVoice(!voice)
          }}
          className={icon}
        >
          {voice ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
        </button>
        <button type="button" aria-label="Close" onClick={close} className={icon}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>

      <div aria-live="polite" className="flex min-h-40 flex-1 flex-col gap-2 overflow-y-auto p-3">
        <p className="max-w-[85%] self-start rounded-xl bg-sunken px-3 py-2">{HELLO[lang]}</p>
        {messages.map((item, index) => (
          <div key={index} className={`max-w-[85%] rounded-xl px-3 py-2 ${item.mine ? 'self-end bg-leaf text-on-leaf' : 'self-start bg-sunken'}`}>
            <p className="whitespace-pre-line">{item.text}</p>
            {item.link ? (
              <Link to={item.link} className="inline-flex min-h-11 items-center font-semibold text-brand underline">
                Open that page
              </Link>
            ) : null}
            {item.source === 'ai' ? <span className="block text-sm text-muted">Answered by AI. It can be wrong.</span> : null}
          </div>
        ))}
        {busy ? <p className="self-start text-muted">Thinking…</p> : null}
        {problem ? <p role="alert" className="text-urgent">{problem}</p> : null}
        <div ref={end} />
      </div>

      <form
        className="flex gap-1 border-t border-line p-2"
        onSubmit={(event) => {
          event.preventDefault()
          ask(input)
        }}
      >
        {Recognition ? (
          <button
            type="button"
            aria-label={listening ? 'Stop listening' : 'Speak your question'}
            aria-pressed={listening}
            onClick={listen}
            className={`${icon} ${listening ? 'bg-urgent text-surface' : 'border border-line-strong'}`}
          >
            <Mic size={20} aria-hidden="true" />
          </button>
        ) : null}
        <input
          value={input}
          maxLength={300}
          onChange={(event) => setInput(event.target.value)}
          aria-label="Your question"
          placeholder={listening ? 'Listening…' : 'Type your question'}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3"
        />
        <button type="submit" aria-label="Send" disabled={busy} className={`${icon} bg-leaf text-on-leaf`}>
          <Send size={20} aria-hidden="true" />
        </button>
      </form>
    </section>
  )
}
