import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { notesApi } from '../../api/notes';
import { useUIStore } from '../../store/uiStore';
import type { Folder, Note, Tag } from '../../types';
import { getWordStats } from '../../utils/templates';
import {
  CheckSquareIcon,
  FileTextIcon,
  FlameIcon,
  PanelLeftIcon,
} from '../ui/Icons';
import ToggleSwitch from '../ui/ToggleSwitch';
import { ToolGuideButton } from '../ui/ToolGuide';

interface InsightsViewProps {
  folders: Folder[];
  tags: Tag[];
  onOpenNote: (note: Note) => void;
}

function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function InsightsView({
  folders,
  tags,
  onOpenNote,
}: InsightsViewProps) {
  const { sidebarCollapsed, toggleSidebar, setMobileSidebarOpen, setView } =
    useUIStore();
  const [includeArchived, setIncludeArchived] = useState(true);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const { data: activeNotes = [], isLoading: loadingActive } = useQuery({
    queryKey: ['notes', 'insights', 'all'],
    queryFn: () => notesApi.getNotes({ view: 'all', limit: 200 }),
  });

  const { data: archivedNotes = [], isLoading: loadingArchived } = useQuery({
    queryKey: ['notes', 'insights', 'archived'],
    queryFn: () => notesApi.getNotes({ view: 'archived', limit: 200 }),
    enabled: includeArchived,
  });

  const notes = useMemo(
    () => (includeArchived ? [...activeNotes, ...archivedNotes] : activeNotes),
    [activeNotes, archivedNotes, includeArchived]
  );

  const metrics = useMemo(() => {
    let totalWords = 0;
    let totalTasks = 0;
    let completedTasks = 0;
    let activeReminders = 0;
    const byDay = new Map<string, Note[]>();

    for (const note of notes) {
      totalWords += getWordStats(note.content).words;

      const checklist = note.checklistItems || [];
      totalTasks += checklist.length;
      completedTasks += checklist.filter((c) => c.completed).length;

      // Also count inline markdown checkboxes
      const inlineMatches = note.content.match(/^\s*[-*+]\s+\[([ xX])\]/gm);
      if (inlineMatches) {
        totalTasks += inlineMatches.length;
        completedTasks += inlineMatches.filter((m) =>
          /\[[xX]\]/.test(m)
        ).length;
      }

      activeReminders += (note.reminders || []).filter((r) => !r.fired).length;

      const key = toDayKey(new Date(note.noteDate));
      const list = byDay.get(key) || [];
      list.push(note);
      byDay.set(key, list);
    }

    // Current & Longest streak across days with at least 1 note
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let currentStreak = 0;
    const cursor = new Date(today);
    if (!byDay.has(toDayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (byDay.has(toDayKey(cursor))) {
      currentStreak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    const sortedDays = Array.from(byDay.keys()).sort();
    let longestStreak = 0;
    let run = 0;
    let prevTime: number | null = null;
    for (const dayStr of sortedDays) {
      const t = new Date(`${dayStr}T00:00:00`).getTime();
      if (prevTime !== null && Math.round((t - prevTime) / 86_400_000) === 1) {
        run++;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevTime = t;
    }

    // Last 84 days (12 weeks) heatmap
    const heatmapDays: { key: string; label: string; count: number }[] = [];
    for (let offset = 83; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(d.getDate() - offset);
      const key = toDayKey(d);
      heatmapDays.push({
        key,
        label: d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        count: byDay.get(key)?.length ?? 0,
      });
    }

    const taskPct =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      totalWords,
      totalTasks,
      completedTasks,
      taskPct,
      activeReminders,
      currentStreak,
      longestStreak,
      heatmapDays,
      byDay,
    };
  }, [notes]);

  const heatCellColor = (count: number) => {
    if (count === 0) return 'bg-zinc-100 dark:bg-zinc-800/80';
    if (count === 1) return 'bg-indigo-200 dark:bg-indigo-900/70';
    if (count === 2) return 'bg-indigo-400 dark:bg-indigo-700';
    if (count <= 4) return 'bg-indigo-500 dark:bg-indigo-500';
    return 'bg-indigo-700 dark:bg-indigo-400';
  };

  const selectedDayNotes = selectedDayKey
    ? metrics.byDay.get(selectedDayKey) || []
    : [];

  const maxFolderCount = Math.max(
    1,
    ...folders.map((f) => f.noteCount ?? 0)
  );

  return (
    <div className="flex-1 h-full flex flex-col bg-white dark:bg-[#0f1117] min-w-0 overflow-hidden">
      <header className="h-12 px-4 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="md:hidden p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <PanelLeftIcon size={15} />
          </button>
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <PanelLeftIcon size={15} />
            </button>
          )}
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Workspace Insights & Streak
          </h2>
          {(loadingActive || loadingArchived) && (
            <span className="text-xs text-zinc-400">Calculating...</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <ToolGuideButton guideId="insights" />
          <div className="w-48">
            <ToggleSwitch
              checked={includeArchived}
              onChange={() => setIncludeArchived((v) => !v)}
              label="Include Archived"
            />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Top Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-[#f7f8fa]/70 dark:bg-[#13151d]">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <FlameIcon size={14} className="text-amber-500" />
              <span>Writing Streak</span>
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
              {metrics.currentStreak}d
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-400">
              Best streak: {metrics.longestStreak} days
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-[#f7f8fa]/70 dark:bg-[#13151d]">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <FileTextIcon size={14} className="text-indigo-500" />
              <span>Total Notes</span>
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
              {notes.length}
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-400">
              {metrics.totalWords.toLocaleString()} total words
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-[#f7f8fa]/70 dark:bg-[#13151d]">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <CheckSquareIcon size={14} className="text-emerald-500" />
              <span>Task Completion</span>
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
              {metrics.taskPct}%
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-400">
              {metrics.completedTasks} / {metrics.totalTasks} tasks done
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-[#f7f8fa]/70 dark:bg-[#13151d]">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Scheduled Reminders
            </div>
            <div className="mt-2 text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
              {metrics.activeReminders}
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-400">
              {folders.length} notebooks · {tags.length} tags
            </div>
          </div>
        </div>

        {/* 12-Week Activity Heatmap */}
        <section className="p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#13151d] space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                12-Week Writing Activity
              </h3>
              <p className="text-xs text-zinc-400">
                Click any square to inspect notes written on that day
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <span>Less</span>
              <span className="w-3 h-3 rounded-xs bg-zinc-100 dark:bg-zinc-800/80" />
              <span className="w-3 h-3 rounded-xs bg-indigo-200 dark:bg-indigo-900/70" />
              <span className="w-3 h-3 rounded-xs bg-indigo-400 dark:bg-indigo-700" />
              <span className="w-3 h-3 rounded-xs bg-indigo-500" />
              <span className="w-3 h-3 rounded-xs bg-indigo-700 dark:bg-indigo-400" />
              <span>More</span>
            </div>
          </div>

          <div className="grid grid-cols-12 sm:grid-flow-col sm:grid-rows-7 gap-1.5 overflow-x-auto pb-1">
            {metrics.heatmapDays.map((day) => (
              <button
                key={day.key}
                type="button"
                onClick={() => setSelectedDayKey(day.key)}
                title={`${day.label}: ${day.count} ${day.count === 1 ? 'note' : 'notes'}`}
                className={`w-4 h-4 rounded-xs transition-transform hover:scale-110 ${heatCellColor(
                  day.count
                )} ${
                  selectedDayKey === day.key ? 'ring-2 ring-zinc-900 dark:ring-white' : ''
                }`}
              />
            ))}
          </div>

          {selectedDayKey && (
            <div className="pt-3 border-t border-zinc-200/70 dark:border-zinc-800">
              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 mb-2">
                {selectedDayKey} ({selectedDayNotes.length}{' '}
                {selectedDayNotes.length === 1 ? 'note' : 'notes'})
              </div>
              {selectedDayNotes.length === 0 ? (
                <p className="text-xs text-zinc-400">No notes dated on this day.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedDayNotes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onOpenNote(n)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0f1117] hover:border-indigo-400 text-xs text-zinc-800 dark:text-zinc-100"
                    >
                      <span>{n.icon || '📝'}</span>
                      <span>{n.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Breakdown by Notebook & Tags */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#13151d] space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Notes by Notebook
            </h3>
            {folders.length === 0 ? (
              <p className="text-xs text-zinc-400">No notebooks created yet.</p>
            ) : (
              <div className="space-y-2.5">
                {folders.map((folder) => {
                  const count = folder.noteCount ?? 0;
                  const pct = Math.round((count / maxFolderCount) * 100);
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setView('folder', { folderId: folder.id })}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-zinc-700 dark:text-zinc-200 group-hover:text-indigo-500">
                          {folder.icon} {folder.name}
                        </span>
                        <span className="text-zinc-400 tabular-nums">{count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: folder.color || '#6366f1',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#13151d] space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Tag Distribution
            </h3>
            {tags.length === 0 ? (
              <p className="text-xs text-zinc-400">No tags created yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setView('tag', { tagId: tag.id })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 bg-zinc-50/70 dark:bg-[#0f1117] text-xs transition-colors"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      #{tag.name}
                    </span>
                    <span className="text-zinc-400 tabular-nums">
                      {tag.noteCount ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
