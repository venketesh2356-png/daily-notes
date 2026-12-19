import { VOICE_LANGUAGES } from '../../hooks/useVoiceDictation';
import { MicIcon, MicOffIcon } from './Icons';

interface VoiceDictationControlProps {
  supported: boolean;
  isListening: boolean;
  language: string;
  onLanguageChange: (code: string) => void;
  onToggle: () => void;
  compact?: boolean;
}

export function VoiceDictationControl({
  supported,
  isListening,
  language,
  onLanguageChange,
  onToggle,
  compact = false,
}: VoiceDictationControlProps) {
  if (!supported) {
    return (
      <button
        type="button"
        onClick={onToggle}
        title="Voice dictation requires Chrome, Edge, or Safari"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      >
        <MicOffIcon size={13} />
        {!compact && <span className="hidden sm:inline">Voice</span>}
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-1">
      <select
        value={language}
        onChange={(e) => onLanguageChange(e.target.value)}
        title="Dictation language"
        aria-label="Dictation language"
        className="h-7 px-1.5 text-[10px] font-semibold rounded-md border border-zinc-200/80 dark:border-zinc-700 bg-transparent text-zinc-600 dark:text-zinc-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
      >
        {VOICE_LANGUAGES.map((lang) => (
          <option
            key={lang.code}
            value={lang.code}
            className="bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100"
          >
            {compact ? lang.short : `${lang.short} — ${lang.label}`}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={onToggle}
        title={isListening ? 'Stop voice dictation' : 'Start voice-to-note dictation'}
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
          isListening
            ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
            : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
        }`}
      >
        {isListening ? (
          <>
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>Stop</span>
          </>
        ) : (
          <>
            <MicIcon size={13} />
            {!compact && <span className="hidden sm:inline">Dictate</span>}
          </>
        )}
      </button>
    </div>
  );
}

interface VoiceInterimBannerProps {
  language: string;
  interimTranscript: string;
  onStop: () => void;
}

export function VoiceInterimBanner({
  language,
  interimTranscript,
  onStop,
}: VoiceInterimBannerProps) {
  const langObj = VOICE_LANGUAGES.find((l) => l.code === language);
  return (
    <div className="px-4 py-1.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200/80 dark:border-rose-900/60 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
        <span className="font-semibold shrink-0">
          Listening ({langObj?.label ?? language}):
        </span>
        <span className="truncate italic text-rose-600 dark:text-rose-300">
          {interimTranscript || 'Speak now — text will appear automatically...'}
        </span>
      </div>
      <button
        type="button"
        onClick={onStop}
        className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-semibold shrink-0"
      >
        Stop
      </button>
    </div>
  );
}
