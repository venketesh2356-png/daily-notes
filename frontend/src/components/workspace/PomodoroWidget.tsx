import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  TimerIcon,
  XIcon,
} from '../ui/Icons';
import ToggleSwitch from '../ui/ToggleSwitch';

type TimerMode = 'focus' | 'short' | 'long';

const MODE_SECONDS: Record<TimerMode, number> = {
  focus: 25 * 60,
  short: 5 * 60,
  long: 15 * 60,
};

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.42);
    });
  } catch {
    // ignore Web Audio errors
  }
}

export default function PomodoroWidget() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<TimerMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState(MODE_SECONDS.focus);
  const [running, setRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [completedSessions, setCompletedSessions] = useState(0);

  useEffect(() => {
    if (!running) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (soundEnabled) playChime();
          if (mode === 'focus') {
            setCompletedSessions((c) => c + 1);
            toast.success('Focus session complete! Time for a break.');
          } else {
            toast.success('Break finished! Ready to focus.');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [running, mode, soundEnabled]);

  const switchMode = (nextMode: TimerMode) => {
    setRunning(false);
    setMode(nextMode);
    setSecondsLeft(MODE_SECONDS[nextMode]);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(MODE_SECONDS[mode]);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Focus Timer"
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-mono transition-colors ${
          running
            ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/70'
            : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
        }`}
      >
        <TimerIcon size={13} />
        <span>
          {mins}:{secs}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-64 z-40 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-xl p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Focus Timer
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-zinc-400 hover:text-zinc-600"
            >
              <XIcon size={13} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#0f1117]">
            {(
              [
                { id: 'focus', label: 'Focus' },
                { id: 'short', label: 'Break' },
                { id: 'long', label: 'Long' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => switchMode(opt.id)}
                className={`py-1 rounded-md text-[11px] font-medium transition-colors ${
                  mode === opt.id
                    ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="text-center py-2">
            <div className="text-3xl font-mono font-bold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
              {mins}:{secs}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">
              {completedSessions} focus{' '}
              {completedSessions === 1 ? 'session' : 'sessions'} today
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (secondsLeft === 0) {
                  setSecondsLeft(MODE_SECONDS[mode]);
                }
                setRunning((r) => !r);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              {running ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
              <span>{running ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={resetTimer}
              title="Reset"
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RotateCcwIcon size={13} />
            </button>
          </div>

          <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
            <ToggleSwitch
              checked={soundEnabled}
              onChange={() => setSoundEnabled((s) => !s)}
              label="Completion Chime"
            />
          </div>
        </div>
      )}
    </div>
  );
}
