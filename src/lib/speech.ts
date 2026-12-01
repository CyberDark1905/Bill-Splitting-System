/**
 * Thin wrapper around the browser's built-in speech recognition (Web Speech API).
 * Free: Chrome on Android uses Google's speech service, Safari on iPhone uses Apple's dictation.
 * Needs internet on most phones. Not every browser has it, so callers must check isSupported().
 *
 * Phones are unreliable here, so this wrapper:
 * - keeps words the phone showed but never "finalised" (iPhone drops them when you tap stop);
 * - restarts by itself when the phone stops after a pause, until you tap stop;
 * - uses one-phrase sessions on Android, where continuous mode repeats or loses words.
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
  maxAlternatives: number
  onstart: (() => void) | null
  onaudiostart: (() => void) | null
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

// English variants every phone's speech service handles well. Others (e.g. en-MY) can silently
// return nothing on some phones, so they fall back to US English.
const WELL_SUPPORTED = ['en-US', 'en-GB', 'en-AU', 'en-IN', 'en-CA']

function pickLanguage(): string {
  const want = typeof navigator !== 'undefined' ? navigator.language : ''
  return WELL_SUPPORTED.find((l) => l.toLowerCase() === want?.toLowerCase()) ?? 'en-US'
}

/** Friendly text for the error codes the API reports. */
export function speechErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return "The microphone or speech service isn't allowed here. Allow microphone access, or use your keyboard's 🎤 key in the box below instead."
    case 'audio-capture':
      return 'No microphone was found, or another app is using it.'
    case 'network':
      return 'Speech recognition needs internet. You can still type in the box below.'
    case 'no-speech':
    case 'heard-nothing':
      return "Didn't catch anything. Wait for “Listening, speak now”, then speak close to the phone. Or tap the box and use your keyboard's 🎤 key."
    case 'language-not-supported':
      return "This phone's speech service doesn't support English recognition here. Use your keyboard's 🎤 key in the box below."
    default:
      return `Speech recognition stopped (${code}). You can use your keyboard's 🎤 key in the box below instead.`
  }
}

export interface Listening {
  stop: () => void
}

const join = (...parts: string[]) =>
  parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join(' ')

const detach = (r: Recognition) => {
  r.onstart = r.onaudiostart = r.onresult = r.onerror = r.onend = null
}

// A recogniser from an earlier tap that hasn't fully let go of the microphone makes the next one
// hear nothing on some phones. Track it, so a new start can shut it down and give the mic a moment.
let lingering: Recognition | null = null
let lastEndAt = 0
const SETTLE_MS = 400

/**
 * Start listening. Must be called from a tap (phones require it).
 * - `onReady`: the microphone is live; tell the user to speak.
 * - `onText`: everything heard so far, plus the words still being recognised.
 * - `onEnd`: listening is over (tapped stop, error, or a long silence) with the full text.
 */
export function startListening(opts: {
  onReady: () => void
  onText: (finalText: string, interimText: string) => void
  onError: (code: string) => void
  onEnd: (finalText: string) => void
}): Listening {
  const Ctor = ctor()
  if (!Ctor) throw new Error('Speech recognition is not supported in this browser.')
  const android = /android/i.test(navigator.userAgent)

  let lang = pickLanguage()
  let committed = ''
  let sessionFinal = ''
  let sessionInterim = ''
  let heardInSession = false
  let silentSessions = 0
  let restarts = 0
  let stopped = false
  let failed = false
  let done = false
  let rec: Recognition | null = null
  let running = false // between start() and that recogniser's onend
  let timer: ReturnType<typeof setTimeout> | undefined // pending start, ready or stop fallback
  let readyTimer: ReturnType<typeof setTimeout> | undefined

  const emit = () => opts.onText(join(committed, sessionFinal), sessionInterim)
  const commit = () => {
    // Keep words that were shown but never finalised (iPhone drops them on stop).
    committed = join(committed, sessionFinal, sessionInterim)
    sessionFinal = ''
    sessionInterim = ''
  }
  const finish = () => {
    if (done) return
    done = true
    clearTimeout(timer)
    clearTimeout(readyTimer)
    const r = rec
    if (r && running) {
      // Still holding the microphone: shut it down for real before anyone starts again.
      detach(r)
      lingering = r
      r.onend = () => {
        if (lingering === r) lingering = null
        lastEndAt = Date.now()
      }
      try {
        r.abort()
      } catch {
        lingering = null
      }
    } else {
      lastEndAt = Date.now()
    }
    opts.onEnd(committed)
  }

  const begin = () => {
    if (done) return
    const r = new Ctor()
    rec = r
    r.lang = lang
    r.continuous = !android
    r.interimResults = true
    r.maxAlternatives = 1
    sessionFinal = ''
    sessionInterim = ''
    heardInSession = false

    // "Ready" once audio is actually being captured, so the first words aren't lost.
    // Some browsers never report that, so fall back to shortly after the start.
    const ready = () => {
      clearTimeout(readyTimer)
      if (!done) opts.onReady()
    }
    r.onstart = () => {
      readyTimer = setTimeout(ready, 600)
    }
    r.onaudiostart = ready
    r.onresult = (e) => {
      // Rebuild from all of this session's results each time (phones re-deliver earlier ones).
      let f = ''
      let im = ''
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) f += `${res[0].transcript} `
        else im += `${res[0].transcript} `
      }
      sessionFinal = f.trim()
      sessionInterim = im.trim()
      if (sessionFinal || sessionInterim) heardInSession = true
      emit()
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return // a quiet moment: restart below
      if (e.error === 'language-not-supported' && lang !== 'en-US') {
        lang = 'en-US' // restart below with US English
        return
      }
      failed = true
      // iPhones may refuse a restart that didn't come from a tap: just stop quietly with what we have.
      const refusedRestart = restarts > 0 && (e.error === 'not-allowed' || e.error === 'service-not-allowed')
      if (!refusedRestart) opts.onError(e.error)
    }
    r.onend = () => {
      running = false
      clearTimeout(readyTimer)
      commit()
      silentSessions = heardInSession ? 0 : silentSessions + 1
      emit()
      // Phones stop after a short pause: carry on until tapped stop, or about 15 seconds of silence.
      if (!stopped && !failed && silentSessions < 3 && restarts < 60) {
        restarts++
        if (android) {
          // Android's recogniser reports "busy" if asked again straight away.
          timer = setTimeout(() => {
            try {
              begin()
            } catch {
              finish()
            }
          }, 250)
          return
        }
        try {
          begin()
          return
        } catch {
          // fall through and finish
        }
      }
      if (!committed && !failed) opts.onError('heard-nothing')
      finish()
    }
    r.start()
    running = true
  }

  // Shut down anything left over from the last time, then start once the microphone is free.
  let wait = Math.max(0, SETTLE_MS - (Date.now() - lastEndAt))
  if (lingering) {
    try {
      lingering.abort()
    } catch {
      // already gone
    }
    lingering = null
    wait = SETTLE_MS
  }
  if (wait > 0) {
    timer = setTimeout(() => {
      try {
        begin()
      } catch (e) {
        opts.onError(e instanceof Error ? e.message : String(e))
        finish()
      }
    }, wait)
  } else {
    begin()
  }

  return {
    stop: () => {
      if (done) return
      stopped = true
      if (!running) {
        // Between sessions (or not started yet): nothing to wait for.
        commit()
        emit()
        finish()
        return
      }
      try {
        rec?.stop()
      } catch {
        commit()
        finish()
        return
      }
      // Normally onend follows within a moment. If the phone never sends it, end anyway.
      clearTimeout(timer)
      timer = setTimeout(() => {
        commit()
        emit()
        finish()
      }, 1500)
    },
  }
}
