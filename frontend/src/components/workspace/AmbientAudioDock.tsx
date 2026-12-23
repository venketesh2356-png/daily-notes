import { useEffect, useState } from 'react';
import { ambientAudio, type AmbientAudioState } from '../../utils/ambientAudio';
import { useUIStore } from '../../store/uiStore';
import { HeadphonesIcon, PauseIcon } from '../ui/Icons';

export default function AmbientAudioDock() {
  const { setView } = useUIStore();
  const [state, setState] = useState<AmbientAudioState>(() =>
    ambientAudio.getState()
  );

  useEffect(() => {
    return ambientAudio.subscribe(() => {
      setState(ambientAudio.getState());
    });
  }, []);

  if (!state.playing) return null;

  return (
    <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-4 right-4 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full border border-indigo-200 dark:border-indigo-800/80 bg-white/95 dark:bg-[#161922]/95 backdrop-blur-md shadow-lg text-xs">
      <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
      <button
        type="button"
        onClick={() => setView('toolkit')}
        className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-100 hover:text-indigo-600 dark:hover:text-indigo-400"
      >
        <HeadphonesIcon size={13} className="text-indigo-500" />
        <span>{state.presetName || 'Focus Mix'}</span>
      </button>
      <button
        type="button"
        onClick={() => ambientAudio.setPlaying(false)}
        title="Pause focus audio"
        className="p-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/50 transition-colors"
      >
        <PauseIcon size={11} />
      </button>
    </div>
  );
}
