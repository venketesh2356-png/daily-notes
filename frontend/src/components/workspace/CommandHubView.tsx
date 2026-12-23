import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import { useCloudModule } from '../../hooks/useCloudModule';
import { useVoiceDictation } from '../../hooks/useVoiceDictation';
import {
  VoiceDictationControl,
  VoiceInterimBanner,
} from '../ui/VoiceDictationControl';
import { ToolGuideButton } from '../ui/ToolGuide';
import type { Note, NoteStats, User } from '../../types';
import {
  DEFAULT_HABITS,
  DEFAULT_KANBAN_TASKS,
  getTodayDateKey,
  type HabitItem,
  type KanbanTask,
} from '../../types/workspace';
import { ambientAudio, type AmbientAudioState } from '../../utils/ambientAudio';
import { getWordStats } from '../../utils/templates';
import {
  BookmarkIcon,
  CheckIcon,
  CompassIcon,
  FileTextIcon,
  GlobeIcon,
  HeadphonesIcon,
  KanbanIcon,
  LogOutIcon,
  PanelLeftIcon,
  PauseIcon,
  PenToolIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  UploadIcon,
  WrenchIcon,
} from '../ui/Icons';

interface CommandHubViewProps {
  user: User | null;
  stats?: NoteStats;
  recentNotes: Note[];
  recentHtmlFiles: Note[];
  onOpenNote: (note: Note) => void;
  onCreateNote: () => void;
  onOpenTodayJournal?: () => void;
  onOpenImportHtml: () => void;
  onOpenSettings: () => void;
  onStartTour?: () => void;
  onLogout: () => void;
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
}

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function CommandHubView({
  user,
  stats,
  recentNotes,
  recentHtmlFiles,
  onOpenNote,
  onCreateNote,
  onOpenTodayJournal,
  onOpenImportHtml,
  onOpenSettings,
  onStartTour,
  onLogout,
  onSaveToNote,
}: CommandHubViewProps) {
  const {
    sidebarCollapsed,
    toggleSidebar,
    setMobileSidebarOpen,
    setView,
    setCommandPaletteOpen,
  } = useUIStore();

  const [now, setNow] = useState(() => new Date());
  const [quickTaskInput, setQuickTaskInput] = useState('');
  const [audioState, setAudioState] = useState<AmbientAudioState>(() =>
    ambientAudio.getState()
  );

  const { data: scratchpad, setData: setScratchpad, syncing: scratchSyncing } =
    useCloudModule<string>('scratchpad', '');
  const scratchpadRef = useRef(scratchpad);

  useEffect(() => {
    scratchpadRef.current = scratchpad;
  }, [scratchpad]);

  const voice = useVoiceDictation({
    onFinalTranscript: (spoken) => {
      const prev = scratchpadRef.current;
      const sep = prev && !/[\s\n]$/.test(prev) ? ' ' : '';
      const next = prev + sep + spoken;
      scratchpadRef.current = next;
      setScratchpad(next);
    },
  });
  const { data: tasks, setData: setTasks } = useCloudModule<KanbanTask[]>(
    'kanban',
    DEFAULT_KANBAN_TASKS
  );
  const { data: habits, setData: setHabits } = useCloudModule<HabitItem[]>(
    'habits',
    DEFAULT_HABITS
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return ambientAudio.subscribe(() => setAudioState(ambientAudio.getState()));
  }, []);

  const todayKey = getTodayDateKey();

  const openTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.column !== 'done')
        .sort((a, b) => {
          const rank = { urgent: 0, high: 1, medium: 2, low: 3 };
          return rank[a.priority] - rank[b.priority];
        }),
    [tasks]
  );

  const habitStats = useMemo(() => {
    const total = habits.length;
    const completed = habits.filter((h) => h.completedDates.includes(todayKey)).length;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, pct };
  }, [habits, todayKey]);

  const scratchStats = useMemo(() => getWordStats(scratchpad), [scratchpad]);

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTaskInput.trim();
    if (!trimmed) return;
    const nextTask: KanbanTask = {
      id: `k-${Date.now()}`,
      title: trimmed,
      column: 'todo',
      priority: 'medium',
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [nextTask, ...prev]);
    setQuickTaskInput('');
    toast.success('Added to Task Board');
  };

  const handleCompleteTask = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, column: 'done' } : t))
    );
    toast.success('Task completed!');
  };

  const handleToggleHabit = (id: string) => {
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        const exists = h.completedDates.includes(todayKey);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== todayKey)
            : [...h.completedDates, todayKey],
        };
      })
    );
  };

  const handleSaveScratchpad = async () => {
    if (!scratchpad.trim()) {
      toast.error('Scratchpad is empty');
      return;
    }
    const firstLine = scratchpad.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 60);
    await onSaveToNote(
      firstLine || `Quick Capture · ${todayKey}`,
      scratchpad,
      '⚡'
    );
    setScratchpad('');
  };

  const greeting = getGreeting(now.getHours());
  const firstName = user?.email?.split('@')[0] || 'there';

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#f7f8fa] dark:bg-[#0f1117]">
      {/* Top Bar */}
      <header className="sticky top-0 z-10 h-14 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/85 dark:bg-[#13151d]/85 backdrop-blur-md border-b border-zinc-200/70 dark:border-zinc-800/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            title="Open menu"
          >
            <PanelLeftIcon size={16} />
          </button>
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              title="Expand sidebar"
            >
              <PanelLeftIcon size={16} />
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0">
              <SparklesIcon size={14} />
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                Daily Work OS<span className="hidden sm:inline"> · Command Hub</span>
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Search workspace or launch tool"
            className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1117] text-xs text-zinc-500 dark:text-zinc-400 hover:border-indigo-400 transition-colors"
          >
            <SearchIcon size={13} />
            <span className="hidden sm:inline">Search workspace or launch tool...</span>
            <kbd className="hidden sm:inline text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
              ⌘K
            </kbd>
          </button>
          <ToolGuideButton guideId="hub" />
          {onStartTour && (
            <button
              type="button"
              onClick={onStartTour}
              title="Guided Feature Tour"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/35 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 transition-colors"
            >
              <CompassIcon size={13} />
              <span className="hidden sm:inline">Tour</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings"
            className="p-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1117] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
          >
            <SettingsIcon size={14} />
          </button>
          <button
            type="button"
            onClick={onLogout}
            title="Sign Out"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1117] text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <LogOutIcon size={13} />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Hero Greeting & Clock */}
        <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-gradient-to-br from-white via-white to-indigo-50/60 dark:from-[#161922] dark:via-[#161922] dark:to-indigo-950/25 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              {now.toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-50 mt-1">
              {greeting}, <span className="text-indigo-600 dark:text-indigo-400">{firstName}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Notes, Kanban tasks, habits, whiteboard sketches, bookmarks, HTML reports &amp; 8 work utilities — all synced to your cloud workspace.
            </p>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <div className="text-3xl sm:text-4xl font-mono font-bold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
              {now.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </div>
            <div className="flex flex-wrap sm:justify-end gap-2 mt-2">
              {onOpenTodayJournal && (
                <button
                  type="button"
                  onClick={onOpenTodayJournal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-xs font-medium transition-colors"
                >
                  <span aria-hidden="true">☀️</span>
                  <span>Today&rsquo;s Journal</span>
                </button>
              )}
              <button
                type="button"
                onClick={onCreateNote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-xs transition-colors"
              >
                <PlusIcon size={13} />
                <span>New Note</span>
              </button>
              <button
                type="button"
                onClick={onOpenImportHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] hover:border-indigo-400 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors"
              >
                <UploadIcon size={13} className="text-indigo-500" />
                <span>Import HTML</span>
              </button>
            </div>
          </div>
        </section>

        {/* Daily Pulse Metrics */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setView('all')}
            className="text-left p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-indigo-400 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Notes</span>
              <FileTextIcon size={14} className="text-indigo-500" />
            </div>
            <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
              {stats?.all ?? recentNotes.length}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              {stats?.today ?? 0} written today
            </div>
          </button>

          <button
            type="button"
            onClick={() => setView('html')}
            className="text-left p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-sky-400 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>HTML Files</span>
              <GlobeIcon size={14} className="text-sky-500" />
            </div>
            <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
              {stats?.html ?? recentHtmlFiles.length}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              Saved pages & reports
            </div>
          </button>

          <button
            type="button"
            onClick={() => setView('board')}
            className="text-left p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-amber-400 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Open Tasks</span>
              <KanbanIcon size={14} className="text-amber-500" />
            </div>
            <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
              {openTasks.length}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              Kanban &amp; Time-Blocks
            </div>
          </button>

          <button
            type="button"
            onClick={() => setView('board')}
            className="text-left p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-emerald-400 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Today&apos;s Habits</span>
              <SparklesIcon size={14} className="text-emerald-500" />
            </div>
            <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
              {habitStats.pct}%
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              {habitStats.completed} / {habitStats.total} completed
            </div>
          </button>
        </section>

        {/* Quick Launch OS Tools Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setView('board')}
            className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-indigo-400 text-left flex items-center gap-3 transition-all"
          >
            <span className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
              <KanbanIcon size={16} />
            </span>
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Task Board
              </div>
              <div className="text-[11px] text-zinc-400">Kanban · Habits · Blocks</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setView('canvas')}
            className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-indigo-400 text-left flex items-center gap-3 transition-all"
          >
            <span className="p-2 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400">
              <PenToolIcon size={16} />
            </span>
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Canvas Studio
              </div>
              <div className="text-[11px] text-zinc-400">Whiteboard &amp; Sketch</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setView('vault')}
            className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-indigo-400 text-left flex items-center gap-3 transition-all"
          >
            <span className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <BookmarkIcon size={16} />
            </span>
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Vault &amp; Snippets
              </div>
              <div className="text-[11px] text-zinc-400">Links · Prompts · Budget</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setView('toolkit')}
            className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] hover:border-indigo-400 text-left flex items-center gap-3 transition-all"
          >
            <span className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400">
              <WrenchIcon size={16} />
            </span>
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Work Toolkit
              </div>
              <div className="text-[11px] text-zinc-400">8 Day-to-Day Utilities</div>
            </div>
          </button>
        </section>

        {/* Main Hub Grid: Scratchpad + Priorities + Habits + Soundscape */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Cloud Scratchpad */}
          <div className="lg:col-span-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Quick Capture Scratchpad
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Auto-synced to cloud {scratchSyncing ? '· Saving...' : '· Synced'} ·{' '}
                  {scratchStats.words} words
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <VoiceDictationControl
                  supported={voice.supported}
                  isListening={voice.isListening}
                  language={voice.language}
                  onLanguageChange={voice.setLanguage}
                  onToggle={voice.toggle}
                  compact
                />
                {scratchpad.trim() && (
                  <button
                    type="button"
                    onClick={() => setScratchpad('')}
                    className="px-2 py-1 text-[11px] rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleSaveScratchpad()}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  Save as Note
                </button>
              </div>
            </div>
            {voice.isListening && (
              <div className="mb-2 rounded-lg overflow-hidden border border-rose-200/80 dark:border-rose-900/60">
                <VoiceInterimBanner
                  language={voice.language}
                  interimTranscript={voice.interimTranscript}
                  onStop={voice.stop}
                />
              </div>
            )}
            <textarea
              value={scratchpad}
              onChange={(e) => setScratchpad(e.target.value)}
              placeholder="Brain dump, meeting notes, phone numbers, ideas, paste anything here..."
              className="flex-1 min-h-[190px] w-full p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/80 dark:border-zinc-800 text-xs leading-relaxed text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          {/* Priority Tasks + Today's Habits */}
          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Focus Queue
                </h3>
                <button
                  type="button"
                  onClick={() => setView('board')}
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open Kanban →
                </button>
              </div>

              <form onSubmit={handleQuickAddTask} className="flex gap-1.5">
                <input
                  type="text"
                  value={quickTaskInput}
                  onChange={(e) => setQuickTaskInput(e.target.value)}
                  placeholder="Quick add task to board..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  Add
                </button>
              </form>

              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {openTasks.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-2">
                    All caught up! Add a task above or open Task Board.
                  </p>
                ) : (
                  openTasks.slice(0, 5).map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/60 dark:border-zinc-800/60"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            task.priority === 'urgent'
                              ? 'bg-rose-500'
                              : task.priority === 'high'
                              ? 'bg-amber-500'
                              : task.priority === 'medium'
                              ? 'bg-indigo-500'
                              : 'bg-zinc-400'
                          }`}
                        />
                        <span className="text-xs text-zinc-800 dark:text-zinc-100 truncate">
                          {task.title}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCompleteTask(task.id)}
                        title="Mark done"
                        className="p-1 rounded hover:bg-emerald-100 dark:hover:bg-emerald-950/40 text-zinc-400 hover:text-emerald-600 shrink-0"
                      >
                        <CheckIcon size={12} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Habits + Ambient Focus */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Today&apos;s Habits
                  </h3>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {habitStats.completed}/{habitStats.total}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {habits.slice(0, 4).map((h) => {
                    const done = h.completedDates.includes(todayKey);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => handleToggleHabit(h.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                          done
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-zinc-50 dark:bg-[#0f1117] border-zinc-200/70 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span>{h.emoji}</span>
                          <span className="truncate">{h.name}</span>
                        </span>
                        {done && <CheckIcon size={12} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <HeadphonesIcon size={13} className="text-indigo-500" />
                    <span>Focus Sound</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => ambientAudio.toggle()}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium ${
                      audioState.playing
                        ? 'bg-emerald-600 text-white'
                        : 'bg-indigo-600 text-white'
                    }`}
                  >
                    {audioState.playing ? <PauseIcon size={11} /> : <PlayIcon size={11} />}
                    <span>{audioState.playing ? 'Pause' : 'Play'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => ambientAudio.applyPreset('deep-work')}
                    className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-700 dark:text-zinc-200 hover:border-indigo-400"
                  >
                    💻 Deep Coding
                  </button>
                  <button
                    type="button"
                    onClick={() => ambientAudio.applyPreset('rainy-cafe')}
                    className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-700 dark:text-zinc-200 hover:border-indigo-400"
                  >
                    ☕ Rainy Cafe
                  </button>
                  <button
                    type="button"
                    onClick={() => ambientAudio.applyPreset('zen-focus')}
                    className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-700 dark:text-zinc-200 hover:border-indigo-400"
                  >
                    🧘 Zen Drone
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('toolkit')}
                    className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] text-indigo-600 dark:text-indigo-400 hover:border-indigo-400"
                  >
                    🎚 Mixer →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Notes & Recent HTML Files */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Recent Notes
              </h3>
              <button
                type="button"
                onClick={() => setView('all')}
                className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                View all →
              </button>
            </div>
            {recentNotes.length === 0 ? (
              <p className="text-xs text-zinc-400 py-3">No notes yet.</p>
            ) : (
              <div className="space-y-1">
                {recentNotes.slice(0, 5).map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onOpenNote(note)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/60 text-left transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-sm">{note.icon || '📝'}</span>
                      <span className="text-xs font-medium text-zinc-800 dark:text-zinc-100 truncate">
                        {note.title}
                      </span>
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">
                      {new Date(note.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Recent HTML Files
              </h3>
              <button
                type="button"
                onClick={() => setView('html')}
                className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
              >
                Open HTML tab →
              </button>
            </div>
            {recentHtmlFiles.length === 0 ? (
              <p className="text-xs text-zinc-400 py-3">No HTML files saved yet.</p>
            ) : (
              <div className="space-y-1">
                {recentHtmlFiles.slice(0, 5).map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onOpenNote(note)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/60 text-left transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-sm">{note.icon || '🌐'}</span>
                      <span className="text-xs font-medium text-zinc-800 dark:text-zinc-100 truncate">
                        {note.title}
                      </span>
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">
                      {new Date(note.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
