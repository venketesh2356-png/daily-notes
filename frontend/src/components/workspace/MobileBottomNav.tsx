import { useUIStore } from '../../store/uiStore';
import {
  CalendarIcon,
  FileTextIcon,
  GlobeIcon,
  PlusIcon,
  SparklesIcon,
} from '../ui/Icons';

interface MobileBottomNavProps {
  onCreateNote: () => void;
}

export default function MobileBottomNav({ onCreateNote }: MobileBottomNavProps) {
  const { activeView, setView, setSelectedNoteId } = useUIStore();

  const itemClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-lg text-[10px] font-medium transition-colors ${
      active
        ? 'text-indigo-600 dark:text-indigo-400'
        : 'text-zinc-500 dark:text-zinc-400'
    }`;

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#13151d]/95 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800/80 px-2 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] flex items-center justify-around">
      <button
        type="button"
        onClick={() => {
          setSelectedNoteId(null);
          setView('today');
        }}
        className={itemClass(activeView === 'today')}
      >
        <SparklesIcon size={17} />
        <span>Today</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setSelectedNoteId(null);
          setView('all');
        }}
        className={itemClass(activeView === 'all')}
      >
        <FileTextIcon size={17} />
        <span>Notes</span>
      </button>

      <button
        type="button"
        onClick={onCreateNote}
        aria-label="New Note"
        className="flex items-center justify-center w-10 h-10 -mt-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-md"
      >
        <PlusIcon size={18} />
      </button>

      <button
        type="button"
        onClick={() => {
          setSelectedNoteId(null);
          setView('html');
        }}
        className={itemClass(activeView === 'html')}
      >
        <GlobeIcon size={17} />
        <span>HTML</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setSelectedNoteId(null);
          setView('calendar');
        }}
        className={itemClass(activeView === 'calendar')}
      >
        <CalendarIcon size={17} />
        <span>Calendar</span>
      </button>
    </nav>
  );
}
