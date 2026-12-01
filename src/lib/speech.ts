/**
 * Thin wrapper around the browser's built-in speech recognition (Web Speech API).
 * Free: Chrome on Android uses Google's speech service, Safari on iPhone uses Apple's dictation.
 * Needs internet on most phones. Not every browser has it, so callers must check isSupported().
 */

// Minimal typings: the Web Speech API isn't in every TypeScript DOM lib version.
interface RecognitionAlternative {
  transcript: string
}
interface RecognitionResult {
  isFinal: boolean
  0: RecognitionAlternative
}
interface RecognitionEvent {
  results: ArrayLike<RecognitionResult>
}
interface RecognitionErrorEvent {
  error: string
}
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: RecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionCtor = new () => Recognition

function ctor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && ctor() !== null
}

/** Friendly text for the error codes the API reports. */
export function speechErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return "The microphone or speech service isn't allowed here. Allow microphone access, or use your keyboard's 🎤 key in the box below instead."
    case 'audio-capture':
      return 'No microphone was found.'
    case 'network':
      return 'Speech recognition needs internet. You can still type in the box below.'
    case 'no-speech':
      return "Didn't hear anything. Tap the mic and try again, a bit closer to the phone."
    case 'language-not-supported':
      return "This phone's speech service doesn't support the language setting."
    default:
      return `Speech recognition stopped (${code}). You can use your keyboard's 🎤 key in the box below instead.`
  }
}

export interface Listening {
  stop: () => void
}

/**
 * Start listening. `onText` gets the full transcript so far (final + in-progress words) every
 * time it changes. Phones stop by themselves after a pause; `onEnd` fires then too.
 */
export function startListening(opts: {
  onText: (finalText: string, interimText: string) => void
  onError: (code: string) => void
  onEnd: () => void
}): Listening {
  const Ctor = ctor()
  if (!Ctor) throw new Error('Speech recognition is not supported in this browser.')
  const rec = new Ctor()
  // Malaysian English recognises local food names and ringgit amounts better; phones without it fall back.
  rec.lang = 'en-MY'
  rec.continuous = true
  rec.interimResults = true
  let triedFallback = false

  rec.onresult = (e) => {
    // Rebuild from all results each time: Android Chrome can re-deliver earlier results.
    let finalText = ''
    let interim = ''
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i]
      if (r.isFinal) finalText += `${r[0].transcript} `
      else interim += `${r[0].transcript} `
    }
    opts.onText(finalText.trim(), interim.trim())
  }
  rec.onerror = (e) => {
    if (e.error === 'language-not-supported' && !triedFallback) {
      triedFallback = true
      rec.lang = 'en-US'
      try {
        rec.start()
        return
      } catch {
        // fall through to report
      }
    }
    if (e.error !== 'aborted') opts.onError(e.error)
  }
  rec.onend = () => opts.onEnd()
  rec.start()
  return { stop: () => rec.stop() }
}
