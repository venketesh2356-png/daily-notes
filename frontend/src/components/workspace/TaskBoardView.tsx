import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import { useCloudModule } from '../../hooks/useCloudModule';
import { prepareLaterChange } from '../../utils/cloudModules';
import { putBack } from '../../utils/undo';
import { showUndoToast } from '../../utils/undoToast';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  DEFAULT_HABITS,
  DEFAULT_KANBAN_TASKS,
  getTodayDateKey,
  type HabitItem,
  type KanbanColumnId,
  type KanbanPriority,
  type KanbanTask,
  type TimeBlockCategory,
  type TimeBlocksByDate,
} from '../../types/workspace';
import {
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlameIcon,
  KanbanIcon,
  PanelLeftIcon,
  PlusIcon,
  SaveIcon,
  SparklesIcon,
  TrashIcon,
} from '../ui/Icons';

interface TaskBoardViewProps {
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
}

const COLUMNS: { id: KanbanColumnId; label: string; dot: string }[] = [
  { id: 'backlog', label: 'Backlog', dot: 'bg-zinc-400' },
  { id: 'todo', label: 'To Do', dot: 'bg-sky-500' },
  { id: 'in_progress', label: 'In Progress', dot: 'bg-amber-500' },
  { id: 'done', label: 'Done', dot: 'bg-emerald-500' },
];

const HOURS = Array.from({ length: 17 }, (_, i) => {
  const h = i + 6;
  return `${String(h).padStart(2, '0')}:00`;
});

const BLOCK_STYLES: Record<
  TimeBlockCategory,
  { label: string; chip: string }
> = {
  deep: {
    label: 'Deep Work',
    chip: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  },
  meeting: {
    label: 'Meeting',
    chip: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  admin: {
    label: 'Admin',
    chip: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  learning: {
    label: 'Learning',
    chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  break: {
    label: 'Break',
    chip: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  },
};

const HABIT_EMOJIS = ['🎯', '📚', '💪', '🧘', '💧', '✍️', '🚀', '🌙'];
const HABIT_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];

function getLast7DateKeys(): string[] {
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    days.push(`${y}-${m}-${day}`);
  }
  return days;
}

function calcStreak(completedDates: string[]): number {
  const set = new Set(completedDates);
  const cursor = new Date();
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  if (!set.has(fmt(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (set.has(fmt(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const shorten = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

export default function TaskBoardView({ onSaveToNote }: TaskBoardViewProps) {
  const { sidebarCollapsed, toggleSidebar, setMobileSidebarOpen } = useUIStore();
  const [subTab, setSubTab] = useState<'kanban' | 'habits' | 'timeblocks'>('kanban');

  // Kanban state
  const { data: tasks, setData: setTasks, syncing: syncingKanban } =
    useCloudModule<KanbanTask[]>('kanban', DEFAULT_KANBAN_TASKS);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskColumn, setNewTaskColumn] = useState<KanbanColumnId>('todo');
  const [newTaskPriority, setNewTaskPriority] = useState<KanbanPriority>('medium');
  const [newTaskTag, setNewTaskTag] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [kanbanFilter, setKanbanFilter] = useState('');
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);

  // Habits state
  const { data: habits, setData: setHabits, syncing: syncingHabits } =
    useCloudModule<HabitItem[]>('habits', DEFAULT_HABITS);
  const [habitName, setHabitName] = useState('');
  const [habitEmoji, setHabitEmoji] = useState('🎯');
  const [habitColor, setHabitColor] = useState('#6366f1');

  // Time-blocker state
  const { data: timeBlocksByDate, setData: setTimeBlocksByDate, syncing: syncingBlocks } =
    useCloudModule<TimeBlocksByDate>('timeblocks', {});
  const [selectedDate, setSelectedDate] = useState(() => getTodayDateKey());
  const [editingHour, setEditingHour] = useState<string | null>(null);
  const [slotTitle, setSlotTitle] = useState('');
  const [slotCategory, setSlotCategory] = useState<TimeBlockCategory>('deep');

  const last7Days = useMemo(() => getLast7DateKeys(), []);
  const todayKey = getTodayDateKey();

  const filteredTasks = useMemo(() => {
    const q = kanbanFilter.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.tag && t.tag.toLowerCase().includes(q))
    );
  }, [tasks, kanbanFilter]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const item: KanbanTask = {
      id: `k-${Date.now()}`,
      title: newTaskTitle.trim(),
      column: newTaskColumn,
      priority: newTaskPriority,
      tag: newTaskTag.trim() || undefined,
      dueDate: newTaskDue || undefined,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [item, ...prev]);
    setNewTaskTitle('');
    setNewTaskTag('');
    setNewTaskDue('');
  };

  const deleteTask = (task: KanbanTask) => {
    const index = tasks.findIndex((t) => t.id === task.id);
    const change = prepareLaterChange<KanbanTask[]>('kanban');
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    showUndoToast(`Deleted "${shorten(task.title)}"`, () =>
      change((now) => putBack(now, task, index))
    );
  };

  const moveTask = (id: string, target: KanbanColumnId) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, column: target } : t))
    );
  };

  const stepTaskColumn = (task: KanbanTask, dir: -1 | 1) => {
    const idx = COLUMNS.findIndex((c) => c.id === task.column);
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < COLUMNS.length) {
      moveTask(task.id, COLUMNS[nextIdx].id);
    }
  };

  const exportKanbanToNote = async () => {
    const sections = COLUMNS.map((col) => {
      const items = tasks.filter((t) => t.column === col.id);
      const lines = items.map(
        (t) =>
          `- [${col.id === 'done' ? 'x' : ' '}] **${t.title}** (${t.priority.toUpperCase()}${
            t.tag ? ` · #${t.tag}` : ''
          }${t.dueDate ? ` · Due ${t.dueDate}` : ''})`
      );
      return `## ${col.label} (${items.length})\n\n${lines.length ? lines.join('\n') : '_None_'}`;
    });
    await onSaveToNote(
      `Task Standup · ${todayKey}`,
      `# Task Board Standup (${todayKey})\n\n${sections.join('\n\n')}`,
      '📋'
    );
  };

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitName.trim()) return;
    const item: HabitItem = {
      id: `h-${Date.now()}`,
      name: habitName.trim(),
      emoji: habitEmoji,
      color: habitColor,
      completedDates: [],
    };
    setHabits((prev) => [...prev, item]);
    setHabitName('');
  };

  const deleteHabit = (habit: HabitItem) => {
    const index = habits.findIndex((h) => h.id === habit.id);
    const change = prepareLaterChange<HabitItem[]>('habits');
    setHabits((prev) => prev.filter((h) => h.id !== habit.id));
    showUndoToast(`Deleted "${shorten(habit.name)}" and its streak`, () =>
      change((now) => putBack(now, habit, index))
    );
  };

  const toggleHabitDate = (habitId: string, dateKey: string) => {
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dateKey);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== dateKey)
            : [...h.completedDates, dateKey],
        };
      })
    );
  };

  const exportHabitsToNote = async () => {
    const rows = habits.map((h) => {
      const done7 = last7Days.filter((d) => h.completedDates.includes(d)).length;
      return `- ${h.emoji} **${h.name}**: ${done7}/7 days this week (Current streak: ${calcStreak(
        h.completedDates
      )}d)`;
    });
    await onSaveToNote(
      `Weekly Habit Report · ${todayKey}`,
      `# Habit & Streak Report (${todayKey})\n\n${rows.join('\n')}`,
      '🔥'
    );
  };

  const daySchedule = timeBlocksByDate[selectedDate] || {};

  const openSlotEditor = (hour: string) => {
    const existing = daySchedule[hour];
    setEditingHour(hour);
    setSlotTitle(existing?.title ?? '');
    setSlotCategory(existing?.category ?? 'deep');
  };

  const saveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHour) return;
    if (!slotTitle.trim()) {
      clearSlot(editingHour);
      setEditingHour(null);
      return;
    }
    setTimeBlocksByDate((prev) => ({
      ...prev,
      [selectedDate]: {
        ...prev[selectedDate],
        [editingHour]: { title: slotTitle.trim(), category: slotCategory },
      },
    }));
    setEditingHour(null);
    toast.success('Time block updated');
  };

  const clearSlot = (hour: string) => {
    const date = selectedDate;
    const entry = daySchedule[hour];
    if (!entry) return;
    const change = prepareLaterChange<TimeBlocksByDate>('timeblocks');
    setTimeBlocksByDate((prev) => {
      const currentDay = { ...(prev[selectedDate] || {}) };
      delete currentDay[hour];
      return { ...prev, [selectedDate]: currentDay };
    });
    if (editingHour === hour) setEditingHour(null);
    showUndoToast(`Deleted "${shorten(entry.title)}" at ${hour}`, () =>
      change((now) => {
        if (now[date]?.[hour]) {
          toast.error(`${hour} has a new block now, so the old one was not put back`);
          return now;
        }
        return { ...now, [date]: { ...now[date], [hour]: entry } };
      })
    );
  };

  const exportTimeBlocksToNote = async () => {
    const rows = HOURS.filter((h) => daySchedule[h]).map(
      (h) => `- **${h}** [${BLOCK_STYLES[daySchedule[h].category].label}] — ${daySchedule[h].title}`
    );
    await onSaveToNote(
      `Day Plan · ${selectedDate}`,
      `# Daily Time-Block Schedule (${selectedDate})\n\n${
        rows.length ? rows.join('\n') : '_No blocks scheduled yet_'
      }`,
      '🗓️'
    );
  };

  const isSyncing = syncingKanban || syncingHabits || syncingBlocks;

  return (
    <div className="flex-1 h-full flex flex-col bg-[#f7f8fa] dark:bg-[#0f1117] overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/90 dark:bg-[#13151d]/90 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open menu"
            className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <PanelLeftIcon size={16} />
          </button>
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <PanelLeftIcon size={16} />
            </button>
          )}
          <KanbanIcon size={17} className="text-indigo-500 shrink-0" />
          <h1 className="max-sm:sr-only text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            Task Board &amp; Daily Execution
          </h1>
          <span className="text-[11px] text-zinc-400 hidden sm:inline">
            {isSyncing ? '· Syncing...' : '· Cloud Synced'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ToolGuideButton
            guideId={
              subTab === 'kanban'
                ? 'board-kanban'
                : subTab === 'habits'
                  ? 'board-habits'
                  : 'board-timeblocks'
            }
          />
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/70 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('kanban')}
            className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors ${
              subTab === 'kanban'
                ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setSubTab('habits')}
            className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors ${
              subTab === 'habits'
                ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            Habits
          </button>
          <button
            type="button"
            onClick={() => setSubTab('timeblocks')}
            className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors ${
              subTab === 'timeblocks'
                ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            Time-Blocks
          </button>
        </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {subTab === 'kanban' && (
          <div className="space-y-4 max-w-7xl mx-auto">
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <form
                onSubmit={handleAddTask}
                className="flex flex-wrap items-center gap-2 flex-1"
              >
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="New task title..."
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
                <select
                  value={newTaskColumn}
                  onChange={(e) => setNewTaskColumn(e.target.value as KanbanColumnId)}
                  className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs text-zinc-700 dark:text-zinc-200"
                >
                  {COLUMNS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as KanbanPriority)}
                  className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs text-zinc-700 dark:text-zinc-200"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
                <input
                  type="text"
                  value={newTaskTag}
                  onChange={(e) => setNewTaskTag(e.target.value)}
                  placeholder="Tag"
                  className="w-24 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs text-zinc-900 dark:text-zinc-100"
                />
                <input
                  type="date"
                  value={newTaskDue}
                  onChange={(e) => setNewTaskDue(e.target.value)}
                  className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs text-zinc-700 dark:text-zinc-200"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  <PlusIcon size={13} />
                  <span>Add Task</span>
                </button>
              </form>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={kanbanFilter}
                  onChange={(e) => setKanbanFilter(e.target.value)}
                  placeholder="Filter board..."
                  className="w-36 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                />
                <button
                  type="button"
                  onClick={() => void exportKanbanToNote()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                >
                  <SaveIcon size={13} />
                  <span>Save Standup</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {COLUMNS.map((col, colIdx) => {
                const colTasks = filteredTasks.filter((t) => t.column === col.id);
                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragTaskId) {
                        moveTask(dragTaskId, col.id);
                        setDragTaskId(null);
                      }
                    }}
                    className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/60 dark:bg-[#13151d] p-3 flex flex-col md:min-h-[340px]"
                  >
                    <div className="flex items-center justify-between px-1 mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                        <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                          {col.label}
                        </h3>
                      </div>
                      <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 text-zinc-500">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="space-y-2 flex-1">
                      {colTasks.map((task) => (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDragTaskId(task.id)}
                          className="p-3 rounded-xl bg-white dark:bg-[#161922] border border-zinc-200/80 dark:border-zinc-800 shadow-xs space-y-2 cursor-grab active:cursor-grabbing"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 leading-snug">
                              {task.title}
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteTask(task)}
                              className="text-zinc-400 hover:text-rose-500 shrink-0"
                              title="Delete task"
                            >
                              <TrashIcon size={12} />
                            </button>
                          </div>

                          <div className="flex items-center flex-wrap gap-1.5 text-[10px]">
                            <span
                              className={`px-1.5 py-0.5 rounded font-medium uppercase ${
                                task.priority === 'urgent'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                                  : task.priority === 'high'
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                  : task.priority === 'medium'
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                                  : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                              }`}
                            >
                              {task.priority}
                            </span>
                            {task.tag && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                                #{task.tag}
                              </span>
                            )}
                            {task.dueDate && (
                              <span className="text-zinc-400">📅 {task.dueDate}</span>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-800/70">
                            <button
                              type="button"
                              disabled={colIdx === 0}
                              onClick={() => stepTaskColumn(task, -1)}
                              className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                              title="Move left"
                            >
                              <ChevronLeftIcon size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={colIdx === COLUMNS.length - 1}
                              onClick={() => stepTaskColumn(task, 1)}
                              className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                              title="Move right"
                            >
                              <ChevronRightIcon size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'habits' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <form onSubmit={handleAddHabit} className="flex flex-wrap items-center gap-2 flex-1">
                <select
                  value={habitEmoji}
                  onChange={(e) => setHabitEmoji(e.target.value)}
                  className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-sm"
                >
                  {HABIT_EMOJIS.map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={habitName}
                  onChange={(e) => setHabitName(e.target.value)}
                  placeholder="New daily habit (e.g. Read 20 mins)..."
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                />
                <div className="flex items-center gap-1">
                  {HABIT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setHabitColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-4 h-4 rounded-full ${
                        habitColor === c ? 'ring-2 ring-offset-1 ring-zinc-400' : ''
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  <PlusIcon size={13} />
                  <span>Add Habit</span>
                </button>
              </form>

              <button
                type="button"
                onClick={() => void exportHabitsToNote()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 text-xs font-medium text-zinc-700 dark:text-zinc-200 shrink-0"
              >
                <SaveIcon size={13} />
                <span>Save Weekly Report</span>
              </button>
            </div>

            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800 text-zinc-500">
                    <th className="text-left px-4 py-3 font-semibold">Habit</th>
                    {last7Days.map((d) => (
                      <th key={d} className="px-2 py-3 text-center font-medium">
                        <div>
                          {new Date(`${d}T12:00:00`).toLocaleDateString(undefined, {
                            weekday: 'short',
                          })}
                        </div>
                        <div className="text-[10px] text-zinc-400">{d.slice(5)}</div>
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right font-semibold">Streak</th>
                    <th className="px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {habits.map((h) => {
                    const streak = calcStreak(h.completedDates);
                    return (
                      <tr key={h.id}>
                        <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                          <span className="inline-flex items-center gap-2">
                            <span>{h.emoji}</span>
                            <span>{h.name}</span>
                          </span>
                        </td>
                        {last7Days.map((d) => {
                          const checked = h.completedDates.includes(d);
                          return (
                            <td key={d} className="px-2 py-3 text-center">
                              <button
                                type="button"
                                onClick={() => toggleHabitDate(h.id, d)}
                                style={
                                  checked ? { backgroundColor: h.color, borderColor: h.color } : undefined
                                }
                                className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center transition-colors ${
                                  checked
                                    ? 'text-white'
                                    : 'border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 text-transparent'
                                }`}
                              >
                                <CheckIcon size={13} />
                              </button>
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 font-semibold">
                            <FlameIcon size={11} />
                            <span>{streak}d</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => deleteHabit(h)}
                            title="Delete habit"
                            className="text-zinc-400 hover:text-rose-500"
                          >
                            <TrashIcon size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === 'timeblocks' && (
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarIcon size={15} className="text-indigo-500" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs font-medium text-zinc-900 dark:text-zinc-100"
                />
                <span className="text-xs text-zinc-400">
                  Click any hour slot to plan your day
                </span>
              </div>
              <button
                type="button"
                onClick={() => void exportTimeBlocksToNote()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
              >
                <SparklesIcon size={13} />
                <span>Save Day Plan to Note</span>
              </button>
            </div>

            {editingHour && (
              <form
                onSubmit={saveSlot}
                className="rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 flex flex-wrap items-center gap-2"
              >
                <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                  {editingHour}
                </span>
                <input
                  type="text"
                  autoFocus
                  value={slotTitle}
                  onChange={(e) => setSlotTitle(e.target.value)}
                  placeholder="What are you focusing on?"
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
                />
                <select
                  value={slotCategory}
                  onChange={(e) => setSlotCategory(e.target.value as TimeBlockCategory)}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
                >
                  {Object.entries(BLOCK_STYLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                >
                  Save Slot
                </button>
                <button
                  type="button"
                  onClick={() => setEditingHour(null)}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-500"
                >
                  Cancel
                </button>
              </form>
            )}

            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {HOURS.map((hour) => {
                const entry = daySchedule[hour];
                return (
                  <div
                    key={hour}
                    onClick={() => openSlotEditor(hour)}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-[#1c202c] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-12 text-xs font-mono text-zinc-400 shrink-0">
                        {hour}
                      </span>
                      {entry ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${
                              BLOCK_STYLES[entry.category].chip
                            }`}
                          >
                            {BLOCK_STYLES[entry.category].label}
                          </span>
                          <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {entry.title}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-300 dark:text-zinc-700">
                          + Schedule block
                        </span>
                      )}
                    </div>

                    {entry && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearSlot(hour);
                        }}
                        title="Delete time block"
                        className="p-1 rounded text-zinc-400 hover:text-rose-500"
                      >
                        <TrashIcon size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
