import { useCallback, useEffect, useRef, useState } from "react"

type SpeechRecognitionResultEventLike = Event & {
  resultIndex: number
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
}

type SpeechRecognitionErrorEventLike = Event & { error: string }

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

export default function useVoiceCommand(onTranscript: (text: string) => void) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const [listening, setListening] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState("")
  const [error, setError] = useState("")
  const [supported, setSupported] = useState(true)

  useEffect(() => {
    const BrowserRecognition = (window as typeof window & {
      SpeechRecognition?: SpeechRecognitionConstructor
      webkitSpeechRecognition?: SpeechRecognitionConstructor
    }).SpeechRecognition || (window as typeof window & {
      webkitSpeechRecognition?: SpeechRecognitionConstructor
    }).webkitSpeechRecognition
    setSupported(Boolean(BrowserRecognition))
    return () => recognitionRef.current?.stop()
  }, [])

  const stop = useCallback(() => {
    recognitionRef.current?.stop()
    setListening(false)
  }, [])

  const start = useCallback(() => {
    const BrowserRecognition = (window as typeof window & {
      SpeechRecognition?: SpeechRecognitionConstructor
      webkitSpeechRecognition?: SpeechRecognitionConstructor
    }).SpeechRecognition || (window as typeof window & {
      webkitSpeechRecognition?: SpeechRecognitionConstructor
    }).webkitSpeechRecognition

    if (!BrowserRecognition) {
      setError("Voice input is not supported in this browser.")
      setSupported(false)
      return
    }

    setError("")
    setInterimTranscript("")
    const recognition = new BrowserRecognition()
    recognitionRef.current = recognition
    recognition.lang = ["hi-IN", "en-US"].includes(navigator.language) ? navigator.language : "hi-IN"
    recognition.continuous = false
    recognition.interimResults = true

    recognition.onresult = event => {
      let interim = ""
      let finalText = ""
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const transcript = event.results[index][0].transcript
        if (event.results[index].isFinal) finalText += transcript
        else interim += transcript
      }
      setInterimTranscript(interim)
      if (finalText.trim()) onTranscript(finalText.trim())
    }

    recognition.onerror = event => {
      setError(event.error === "not-allowed"
        ? "Microphone permission was denied."
        : event.error === "no-speech"
          ? "No speech detected. Try again."
          : "Could not start voice input.")
      setListening(false)
    }

    recognition.onend = () => {
      setListening(false)
      setInterimTranscript("")
    }

    try {
      recognition.start()
      setListening(true)
    } catch {
      setError("Could not start voice input.")
      setListening(false)
    }
  }, [onTranscript])

  return { supported, listening, interimTranscript, error, start, stop }
}
