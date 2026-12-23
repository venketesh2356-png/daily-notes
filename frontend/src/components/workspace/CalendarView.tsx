import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ALL_NOTES } from '../../utils/paging';
import { REPEAT_LABELS } from '../../utils/reminderTimes';
import { notesApi } from '../../api/notes';
import { useUIStore } from '../../store/uiStore';
import { ToolGuideButton } from '../ui/ToolGuide';
import type { Note } from '../../types';
import { formatRelativeTime, stripMarkdown } from '../../utils/templates';
import {
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PanelLeftIcon,
  PlusIcon,
} from '../ui/Icons';

interface CalendarViewProps {
  onOpenNote: (note: Note) => void;
  onCreateNoteForDate: (dateIso: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function CalendarView({
  onOpenNote,
  onCreateNoteForDate,
}: CalendarViewProps) {
  const { sidebarCollapsed, toggleSidebar, setMobileSidebarOpen } = useUIStore();
  const today = new Date();
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(today));

  const monthKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;

  const { data: monthNotes = [], isLoading } = useQuery({
    queryKey: ['notes', 'calendar', monthKey],
    queryFn: () => notesApi.getNotes({ month: monthKey, limit: ALL_NOTES }),
  });

  const notesByDay = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const note of monthNotes) {
      const key = toDateKey(new Date(note.noteDate));
      const existing = map.get(key) || [];
      existing.push(note);
      map.set(key, existing);
    }
    return map;
  }, [monthNotes]);

  const calendarCells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalSlots = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;

    const cells: { date: Date; key: string; inCurrentMonth: boolean }[] = [];
    for (let i = 0; i < totalSlots; i++) {
      const dayNum = i - firstDayOfWeek + 1;
      const cellDate = new Date(year, month, dayNum);
      cells.push({
        date: cellDate,
        key: toDateKey(cellDate),
        inCurrentMonth: dayNum >= 1 && dayNum <= daysInMonth,
      });
    }
    return cells;
  }, [cursor]);

  const todayKey = toDateKey(today);
  const selectedNotes = notesByDay.get(selectedDateKey) || [];

  const goPrevMonth = () =>
    setCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const goNextMonth = () =>
    setCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  const goToday = () => {
    const now = new Date();
    setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDateKey(toDateKey(now));
  };

  const monthTitle = cursor.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const selectedDateLabel = new Date(`${selectedDateKey}T12:00:00`).toLocaleDateString(
    'en-US',
    { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
  );

  return (
    <div className="flex-1 h-full flex flex-col bg-white dark:bg-[#0f1117] min-w-0">
      {/* Header */}
      <header className="h-12 px-4 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open menu"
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
            {monthTitle}
          </h2>
          {isLoading && (
            <span className="text-xs text-zinc-400">Loading...</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <ToolGuideButton guideId="calendar" />
          <button
            type="button"
            onClick={goPrevMonth}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronLeftIcon size={14} />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Today
          </button>
          <button
            type="button"
            onClick={goNextMonth}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronRightIcon size={14} />
          </button>
        </div>
      </header>

      {/* Main Grid + Day Detail */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Month Grid */}
        <div className="flex-1 flex flex-col min-w-0 overflow-auto p-4">
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="text-center text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 py-1"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="flex-1 grid grid-cols-7 auto-rows-fr gap-1.5 min-h-[420px]">
            {calendarCells.map((cell) => {
              const dayNotes = notesByDay.get(cell.key) || [];
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedDateKey;

              return (
                <div
                  key={cell.key}
                  onClick={() => setSelectedDateKey(cell.key)}
                  className={`group rounded-xl border p-1.5 flex flex-col cursor-pointer transition-all min-h-[82px] ${
                    isSelected
                      ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50/40 dark:bg-indigo-950/20'
                      : cell.inCurrentMonth
                      ? 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#13151d] hover:border-zinc-300 dark:hover:border-zinc-700'
                      : 'border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-[#0c0e13] opacity-55'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-medium w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday
                          ? 'bg-indigo-600 text-white'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateNoteForDate(new Date(`${cell.key}T12:00:00`).toISOString());
                      }}
                      title="New note on this day"
                      className="opacity-0 touch:opacity-100 group-hover:opacity-100 p-0.5 rounded text-zinc-400 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-opacity"
                    >
                      <PlusIcon size={12} />
                    </button>
                  </div>

                  <div className="space-y-1 overflow-hidden">
                    {dayNotes.slice(0, 3).map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenNote(note);
                        }}
                        className="w-full text-left px-1.5 py-0.5 rounded text-[11px] truncate bg-zinc-100 dark:bg-zinc-800/80 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-zinc-800 dark:text-zinc-200 transition-colors"
                      >
                        {note.icon ? `${note.icon} ` : ''}
                        {note.title}
                      </button>
                    ))}
                    {dayNotes.length > 3 && (
                      <div className="text-[10px] text-zinc-400 px-1">
                        +{dayNotes.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Day Panel */}
        <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-zinc-200/80 dark:border-zinc-800/80 bg-[#f7f8fa]/60 dark:bg-[#13151d]/60 p-4 overflow-y-auto shrink-0">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {selectedDateLabel}
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                {selectedNotes.length} {selectedNotes.length === 1 ? 'note' : 'notes'}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onCreateNoteForDate(new Date(`${selectedDateKey}T12:00:00`).toISOString())
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              <PlusIcon size={13} />
              <span>Add</span>
            </button>
          </div>

          {selectedNotes.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400 dark:text-zinc-500">
              No notes dated for this day.
            </div>
          ) : (
            <div className="space-y-2">
              {selectedNotes.map((note) => {
                const activeReminders = note.reminders.filter((r) => !r.fired);
                return (
                  <div
                    key={note.id}
                    onClick={() => onOpenNote(note)}
                    className="p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#0f1117] hover:border-indigo-300 dark:hover:border-indigo-700 cursor-pointer transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {note.icon ? `${note.icon} ` : ''}
                        {note.title}
                      </span>
                      <span className="text-[10px] text-zinc-400 shrink-0">
                        {formatRelativeTime(note.updatedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                      {stripMarkdown(note.content) || 'Empty note'}
                    </p>
                    {activeReminders.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {activeReminders.map((rem) => (
                          <div
                            key={rem.id}
                            className="inline-flex items-center gap-1 text-[10px] text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-1.5 py-0.5 rounded"
                          >
                            <BellIcon size={10} />
                            <span>
                              {new Date(rem.remindAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                              {rem.repeat ? ` · ${REPEAT_LABELS[rem.repeat]}` : ''}
                              {rem.message ? ` · ${rem.message}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
