// Reading aloud uses the voices already in the browser, so it costs nothing.
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export const stopSpeaking = () => canSpeak() && window.speechSynthesis.cancel()

export function speak(text, lang = 'en') {
  if (!canSpeak()) return
  stopSpeaking()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang === 'te' ? 'te-IN' : 'en-IN'
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang.replace('_', '-').startsWith(utterance.lang))
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
}
