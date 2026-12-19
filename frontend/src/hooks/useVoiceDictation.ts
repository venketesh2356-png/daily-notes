import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

const LANG_STORAGE_KEY = 'daily-notes-voice-lang';

export interface VoiceLanguageOption {
  code: string;
  label: string;
  short: string;
}

export const VOICE_LANGUAGES: readonly VoiceLanguageOption[] = [
  { code: 'en-IN', label: 'English (India)', short: 'EN-IN' },
  { code: 'en-US', label: 'English (US)', short: 'EN-US' },
  { code: 'en-GB', label: 'English (UK)', short: 'EN-GB' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)', short: 'HI' },
  { code: 'te-IN', label: 'Telugu (తెలుగు)', short: 'TE' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்)', short: 'TA' },
  { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)', short: 'KN' },
  { code: 'ml-IN', label: 'Malayalam (മലയാളം)', short: 'ML' },
  { code: 'mr-IN', label: 'Marathi (मराठी)', short: 'MR' },
  { code: 'bn-IN', label: 'Bengali (বাংলা)', short: 'BN' },
  { code: 'gu-IN', label: 'Gujarati (ગુજરાતી)', short: 'GU' },
  { code: 'es-ES', label: 'Spanish (Español)', short: 'ES' },
  { code: 'fr-FR', label: 'French (Français)', short: 'FR' },
  { code: 'de-DE', label: 'German (Deutsch)', short: 'DE' },
  { code: 'ja-JP', label: 'Japanese (日本語)', short: 'JA' },
  { code: 'ar-SA', label: 'Arabic (العربية)', short: 'AR' },
] as const;

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function getInitialLanguage(): string {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && VOICE_LANGUAGES.some((l) => l.code === saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'en-IN';
}

interface UseVoiceDictationOptions {
  onFinalTranscript: (text: string) => void;
}

export function useVoiceDictation({
  onFinalTranscript,
}: UseVoiceDictationOptions) {
  const supported = getSpeechRecognitionCtor() !== null;
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [language, setLanguageState] = useState<string>(() =>
    getInitialLanguage()
  );

  const onFinalRef = useRef(onFinalTranscript);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wantListeningRef = useRef(false);
  const languageRef = useRef(language);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const stop = useCallback(() => {
    wantListeningRef.current = false;
    setIsListening(false);
    setInterimTranscript('');
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try {
        rec.stop();
      } catch {
        // ignore stop errors when already stopped
      }
    }
  }, []);

  const startSession = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      toast.error(
        'Voice dictation is not supported in this browser. Try Chrome, Edge, or Safari.'
      );
      return;
    }

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = languageRef.current;

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) {
          const cleaned = transcript.trim();
          if (cleaned) {
            onFinalRef.current(cleaned);
          }
        } else {
          interim += transcript;
        }
      }
      setInterimTranscript(interim.trim());
    };

    rec.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        toast.error('Microphone permission denied. Please allow mic access.');
        stop();
      } else if (event.error === 'audio-capture') {
        toast.error('No microphone detected on this device.');
        stop();
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        toast.error(`Voice error: ${event.error}`);
      }
    };

    rec.onend = () => {
      setInterimTranscript('');
      if (wantListeningRef.current) {
        try {
          rec.start();
        } catch {
          stop();
        }
      } else {
        setIsListening(false);
        recognitionRef.current = null;
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      wantListeningRef.current = true;
      setIsListening(true);
    } catch {
      toast.error('Could not start microphone dictation.');
      stop();
    }
  }, [stop]);

  const start = useCallback(() => {
    if (wantListeningRef.current) return;
    startSession();
  }, [startSession]);

  const toggle = useCallback(() => {
    if (wantListeningRef.current) {
      stop();
    } else {
      start();
    }
  }, [start, stop]);

  const setLanguage = useCallback(
    (code: string) => {
      setLanguageState(code);
      languageRef.current = code;
      try {
        localStorage.setItem(LANG_STORAGE_KEY, code);
      } catch {
        // ignore storage errors
      }
      if (wantListeningRef.current) {
        stop();
        window.setTimeout(() => {
          startSession();
        }, 120);
      }
    },
    [startSession, stop]
  );

  useEffect(() => {
    return () => {
      wantListeningRef.current = false;
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        rec.onend = null;
        rec.onresult = null;
        rec.onerror = null;
        try {
          rec.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return {
    supported,
    isListening,
    interimTranscript,
    language,
    setLanguage,
    start,
    stop,
    toggle,
  };
}
