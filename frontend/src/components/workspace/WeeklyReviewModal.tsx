import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import type { Note } from '../../types';
import type {
  BookmarkItem,
  ExpenseTrackerState,
  FlashcardState,
  HabitItem,
  KanbanTask,
  TimeBlocksByDate,
} from '../../types/workspace';
import {
  buildWeeklyReviewMarkdown,
  computeWeeklyReview,
  DEFAULT_REVIEW_OPTIONS,
  type ReviewPeriod,
  type ReviewSectionOptions,
} from '../../utils/weeklyReview';
import MarkdownPreview from '../editor/MarkdownPreview';
import {
  CheckIcon,
  CopyIcon,
  EyeIcon,
  CodeIcon,
  SaveIcon,
  SparklesIcon,
  XIcon,
} from '../ui/Icons';

interface WeeklyReviewModalProps {
  todayKey: string;
  notes: Note[];
  kanbanTasks: KanbanTask[];
  habits: HabitItem[];
  timeBlocks: TimeBlocksByDate;
  expenses: ExpenseTrackerState;
  flashcards: FlashcardState;
  bookmarks: BookmarkItem[];
  currentStreak: number;
  initialPeriod?: ReviewPeriod;
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
  onClose: () => void;
}

const PERIOD_OPTIONS: Array<{ id: ReviewPeriod; label: string }> = [
  { id: 'last-7', label: 'Last 7 Days' },
  { id: 'this-week', label: 'This Week' },
  { id: 'last-week', label: 'Last Week' },
  { id: 'last-30', label: 'Last 30 Days' },
];

const SECTION_CHIPS: Array<{
  key: keyof ReviewSectionOptions;
  label: string;
}> = [
  { key: 'includeTasks', label: 'Tasks' },
  { key: 'includeHabits', label: 'Habits' },
  { key: 'includeTimeBlocks', label: 'Time Blocks' },
  { key: 'includeMoney', label: 'Money' },
  { key: 'includeStudy', label: 'Study' },
  { key: 'includeNotesIndex', label: 'Notes Index' },
  { key: 'includePrompts', label: 'Prompts' },
];

export default function WeeklyReviewModal({
  todayKey,
  notes,
  kanbanTasks,
  habits,
  timeBlocks,
  expenses,
  flashcards,
  bookmarks,
  currentStreak,
  initialPeriod = 'last-7',
  onSaveToNote,
  onClose,
}: WeeklyReviewModalProps) {
  const [period, setPeriod] = useState<ReviewPeriod>(initialPeriod);
  const [options, setOptions] = useState<ReviewSectionOptions>(
    DEFAULT_REVIEW_OPTIONS
  );
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'raw'>('preview');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const review = useMemo(
    () =>
      computeWeeklyReview({
        period,
        todayKey,
        notes,
        kanbanTasks,
        habits,
        timeBlocks,
        expenses,
        flashcards,
        bookmarks,
        currentStreak,
      }),
    [
      period,
      todayKey,
      notes,
      kanbanTasks,
      habits,
      timeBlocks,
      expenses,
      flashcards,
      bookmarks,
      currentStreak,
    ]
  );

  const markdown = useMemo(
    () => buildWeeklyReviewMarkdown(review, options),
    [review, options]
  );

  const activeTitle =
    customTitle !== null ? customTitle : review.suggestedTitle;

  const toggleSection = (key: keyof ReviewSectionOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
      toast.success('Review Markdown copied');
    } catch {
      toast.error('Could not copy Markdown');
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onSaveToNote(
        activeTitle.trim() || review.suggestedTitle,
        markdown,
        '🗓️'
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const momentumBadgeClass =
    review.momentumScore >= 80
      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
      : review.momentumScore >= 60
        ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
        : review.momentumScore >= 35
          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Weekly Review Generator"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[88vh] max-h-[820px] flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#11131a] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <SparklesIcon size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Weekly Review Generator
                </h2>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${momentumBadgeClass}`}
                >
                  {review.momentumScore}/100 · {review.momentumLabel}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {review.rangeLabel} · Pulled live from Notes, Tasks, Habits,
                Time Blocks, Money & Study
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close weekly review generator"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <XIcon size={16} />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#11131a] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#191d28] border border-zinc-200/70 dark:border-zinc-800">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPeriod(opt.id);
                    setCustomTitle(null);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    period === opt.id
                      ? 'bg-white dark:bg-[#252a3a] text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#191d28] border border-zinc-200/70 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  viewMode === 'preview'
                    ? 'bg-white dark:bg-[#252a3a] text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <EyeIcon size={12} />
                Preview
              </button>
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  viewMode === 'raw'
                    ? 'bg-white dark:bg-[#252a3a] text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <CodeIcon size={12} />
                Raw Markdown
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
              Note title:
            </label>
            <input
              type="text"
              value={activeTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              maxLength={200}
              className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
            {customTitle !== null && (
              <button
                type="button"
                onClick={() => setCustomTitle(null)}
                className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-400 mr-1">Include:</span>
            {SECTION_CHIPS.map((chip) => {
              const active = options[chip.key];
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => toggleSection(chip.key)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                    active
                      ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                  }`}
                >
                  {active && <CheckIcon size={10} />}
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Mini KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822]">
              <div className="text-[10px] text-zinc-400 uppercase tracking-wide">
                Active Days
              </div>
              <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {review.activeDays} / {review.daysCount}
              </div>
            </div>
            <div className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822]">
              <div className="text-[10px] text-zinc-400 uppercase tracking-wide">
                Words Written
              </div>
              <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {review.totalWords.toLocaleString()}
              </div>
            </div>
            <div className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822]">
              <div className="text-[10px] text-zinc-400 uppercase tracking-wide">
                Tasks Done
              </div>
              <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {review.noteTasksDone + review.kanbanDone}{' '}
                <span className="text-xs font-normal text-zinc-400">
                  ({review.taskCompletionPct}%)
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822]">
              <div className="text-[10px] text-zinc-400 uppercase tracking-wide">
                {review.money.entryCount > 0 ? 'Period Spent' : 'Habit Rate'}
              </div>
              <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {review.money.entryCount > 0
                  ? `${review.money.currency}${Math.round(review.money.totalExpense).toLocaleString('en-IN')}`
                  : `${review.overallHabitPct}%`}
              </div>
            </div>
          </div>

          {viewMode === 'raw' ? (
            <pre className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0c0e14] font-mono text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
              {markdown}
            </pre>
          ) : (
            <div className="p-4 sm:p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#0f1117]">
              <MarkdownPreview content={markdown} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Creates a wiki-linked note connected to every page you wrote this
            period.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
            >
              {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              <span>{copied ? 'Copied' : 'Copy Markdown'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              <SaveIcon size={13} />
              <span>{saving ? 'Saving...' : 'Save & Open as Note'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
