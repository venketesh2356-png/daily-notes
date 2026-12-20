import type { Note } from '../types';
import type {
  BookmarkItem,
  ExpenseTrackerState,
  FlashcardState,
  HabitItem,
  KanbanTask,
  TimeBlockCategory,
  TimeBlocksByDate,
} from '../types/workspace';
import { isHtmlDocument } from './htmlImport';
import { isEncryptedContent } from './noteCrypto';
import { getWordStats } from './templates';

export type ReviewPeriod = 'last-7' | 'this-week' | 'last-week' | 'last-30';

export interface ReviewSectionOptions {
  includeTasks: boolean;
  includeHabits: boolean;
  includeTimeBlocks: boolean;
  includeMoney: boolean;
  includeStudy: boolean;
  includeNotesIndex: boolean;
  includePrompts: boolean;
}

export const DEFAULT_REVIEW_OPTIONS: ReviewSectionOptions = {
  includeTasks: true,
  includeHabits: true,
  includeTimeBlocks: true,
  includeMoney: true,
  includeStudy: true,
  includeNotesIndex: true,
  includePrompts: true,
};

export interface WeeklyReviewInput {
  period: ReviewPeriod;
  todayKey: string; // YYYY-MM-DD
  notes: Note[];
  kanbanTasks: KanbanTask[];
  habits: HabitItem[];
  timeBlocks: TimeBlocksByDate;
  expenses: ExpenseTrackerState;
  flashcards: FlashcardState;
  bookmarks: BookmarkItem[];
  currentStreak: number;
}

export interface WeeklyReviewData {
  period: ReviewPeriod;
  periodTitle: 'Weekly Review' | 'Monthly Digest';
  rangeLabel: string;
  startKey: string;
  endKey: string;
  daysCount: number;
  suggestedTitle: string;
  notesWritten: number;
  activeDays: number;
  totalWords: number;
  currentStreak: number;
  topTags: Array<{ name: string; color: string; count: number }>;
  topNotebooks: Array<{ name: string; icon: string; count: number }>;
  highlightedNotes: Array<{
    id: number;
    title: string;
    icon: string;
    dateKey: string;
    words: number;
  }>;
  noteTasksDone: number;
  noteTasksTotal: number;
  taskCompletionPct: number;
  completedItems: string[];
  openItems: string[];
  kanbanDone: number;
  kanbanInProgress: number;
  kanbanTodo: number;
  habitRows: Array<{
    name: string;
    emoji: string;
    hits: number;
    target: number;
    pct: number;
  }>;
  overallHabitPct: number;
  timeBlockTotalHours: number;
  timeBlockByCategory: Record<TimeBlockCategory, number>;
  money: {
    currency: string;
    entryCount: number;
    totalExpense: number;
    totalIncome: number;
    net: number;
    topCategories: Array<{ category: string; amount: number }>;
  };
  study: {
    cardsReviewed: number;
    cardsDueNow: number;
    totalCards: number;
    streakDays: number;
    articlesFinished: number;
  };
  momentumScore: number;
  momentumLabel: 'On Fire' | 'Strong Momentum' | 'Steady Progress' | 'Fresh Start';
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map((n) => parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatRangeLabel(start: Date, end: Date): string {
  const year = end.getFullYear();
  if (start.getFullYear() !== year) {
    return `${formatShortDate(start)}, ${start.getFullYear()} – ${formatShortDate(end)}, ${year}`;
  }
  return `${formatShortDate(start)} – ${formatShortDate(end)}, ${year}`;
}

function escapeTableCell(raw: string): string {
  return raw.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function formatMoney(currency: string, amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `${currency}${rounded.toLocaleString('en-IN', {
    maximumFractionDigits: rounded % 1 === 0 ? 0 : 2,
  })}`;
}

export function getPeriodBounds(period: ReviewPeriod, todayKey: string) {
  const today = parseDateKey(todayKey);
  let start: Date;
  let end: Date;
  let periodTitle: 'Weekly Review' | 'Monthly Digest' = 'Weekly Review';

  if (period === 'this-week') {
    const dow = today.getDay(); // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    start = addDays(today, mondayOffset);
    end = addDays(start, 6);
  } else if (period === 'last-week') {
    const dow = today.getDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    start = addDays(today, mondayOffset - 7);
    end = addDays(start, 6);
  } else if (period === 'last-30') {
    start = addDays(today, -29);
    end = today;
    periodTitle = 'Monthly Digest';
  } else {
    start = addDays(today, -6);
    end = today;
  }

  const dateKeys: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor <= end) {
    dateKeys.push(formatDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  const startKey = formatDateKey(start);
  const endKey = formatDateKey(end);
  const rangeLabel = formatRangeLabel(start, end);

  return {
    startKey,
    endKey,
    dateKeys,
    daysCount: dateKeys.length,
    rangeLabel,
    periodTitle,
  };
}

function dedupeStrings(items: string[], maxCount: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxCount) break;
  }
  return out;
}

export function computeWeeklyReview(input: WeeklyReviewInput): WeeklyReviewData {
  const {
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
  } = input;

  const bounds = getPeriodBounds(period, todayKey);
  const dateKeySet = new Set(bounds.dateKeys);

  // Filter non-HTML notes inside the period range
  const periodNotes = notes.filter((n) => {
    if (isHtmlDocument(n.content)) return false;
    const key = formatDateKey(new Date(n.noteDate));
    return key >= bounds.startKey && key <= bounds.endKey;
  });

  const activeDaySet = new Set<string>();
  let totalWords = 0;
  let noteTasksDone = 0;
  let noteTasksTotal = 0;
  const rawCompleted: string[] = [];
  const rawOpen: string[] = [];

  const tagCounts = new Map<string, { name: string; color: string; count: number }>();
  const folderCounts = new Map<string, { name: string; icon: string; count: number }>();
  const highlightedNotes: WeeklyReviewData['highlightedNotes'] = [];

  for (const note of periodNotes) {
    const dateKey = formatDateKey(new Date(note.noteDate));
    activeDaySet.add(dateKey);

    const encrypted = isEncryptedContent(note.content);
    const words = encrypted ? 0 : getWordStats(note.content).words;
    totalWords += words;

    highlightedNotes.push({
      id: note.id,
      title: note.title || 'Untitled Note',
      icon: note.icon || '📝',
      dateKey,
      words,
    });

    // Checklist panel items
    for (const item of note.checklistItems || []) {
      noteTasksTotal += 1;
      if (item.completed) {
        noteTasksDone += 1;
        rawCompleted.push(item.text);
      } else {
        rawOpen.push(item.text);
      }
    }

    // Inline markdown task items
    if (!encrypted) {
      const lines = note.content.split(/\r?\n/);
      for (const line of lines) {
        const match = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line);
        if (!match) continue;
        const done = match[1].toLowerCase() === 'x';
        const text = match[2].trim();
        if (!text) continue;
        noteTasksTotal += 1;
        if (done) {
          noteTasksDone += 1;
          rawCompleted.push(text);
        } else {
          rawOpen.push(text);
        }
      }
    }

    // Tags
    for (const nt of note.tags || []) {
      const name = nt.tag.name;
      const existing = tagCounts.get(name);
      if (existing) {
        existing.count += 1;
      } else {
        tagCounts.set(name, { name, color: nt.tag.color, count: 1 });
      }
    }

    // Notebooks
    const folderName = note.folder?.name || 'Unfiled';
    const folderIcon = note.folder?.icon || '📁';
    const existingFolder = folderCounts.get(folderName);
    if (existingFolder) {
      existingFolder.count += 1;
    } else {
      folderCounts.set(folderName, { name: folderName, icon: folderIcon, count: 1 });
    }
  }

  highlightedNotes.sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const topTags = Array.from(tagCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const topNotebooks = Array.from(folderCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  // Kanban summary
  let kanbanDone = 0;
  let kanbanInProgress = 0;
  let kanbanTodo = 0;
  for (const task of kanbanTasks) {
    if (task.column === 'done') {
      kanbanDone += 1;
      rawCompleted.push(`[Board] ${task.title}`);
    } else if (task.column === 'in_progress') {
      kanbanInProgress += 1;
      rawOpen.push(`[In Progress] ${task.title}`);
    } else if (task.column === 'todo') {
      kanbanTodo += 1;
      if (task.priority === 'urgent' || task.priority === 'high') {
        rawOpen.push(`[${task.priority === 'urgent' ? 'Urgent' : 'High'}] ${task.title}`);
      }
    }
  }

  const completedItems = dedupeStrings(rawCompleted, 30);
  const openItems = dedupeStrings(rawOpen, 25);

  const combinedDone = noteTasksDone + kanbanDone;
  const combinedTotal = noteTasksTotal + kanbanDone + kanbanInProgress + kanbanTodo;
  const taskCompletionPct =
    combinedTotal > 0 ? Math.round((combinedDone / combinedTotal) * 100) : 0;

  // Habits consistency
  const habitRows = habits.map((h) => {
    const completedSet = new Set(h.completedDates || []);
    let hits = 0;
    for (const key of bounds.dateKeys) {
      if (completedSet.has(key)) hits += 1;
    }
    const target = bounds.daysCount;
    const pct = target > 0 ? Math.round((hits / target) * 100) : 0;
    return {
      name: h.name,
      emoji: h.emoji || '🎯',
      hits,
      target,
      pct,
    };
  });

  const totalHabitHits = habitRows.reduce((s, r) => s + r.hits, 0);
  const totalHabitTargets = habitRows.reduce((s, r) => s + r.target, 0);
  const overallHabitPct =
    totalHabitTargets > 0 ? Math.round((totalHabitHits / totalHabitTargets) * 100) : 0;

  // Time Blocks summary
  const timeBlockByCategory: Record<TimeBlockCategory, number> = {
    deep: 0,
    meeting: 0,
    admin: 0,
    learning: 0,
    break: 0,
  };
  let timeBlockTotalHours = 0;
  for (const [dateKey, dayMap] of Object.entries(timeBlocks || {})) {
    if (!dateKeySet.has(dateKey) || !dayMap) continue;
    for (const entry of Object.values(dayMap)) {
      if (!entry || !entry.title?.trim()) continue;
      const cat = entry.category in timeBlockByCategory ? entry.category : 'deep';
      timeBlockByCategory[cat] += 1;
      timeBlockTotalHours += 1;
    }
  }

  // Money & Bills snapshot
  const categoryTotals = new Map<string, number>();
  let entryCount = 0;
  let totalExpense = 0;
  let totalIncome = 0;
  for (const e of expenses.entries || []) {
    if (e.date < bounds.startKey || e.date > bounds.endKey) continue;
    entryCount += 1;
    if (e.type === 'income') {
      totalIncome += Number(e.amount || 0);
    } else {
      const amt = Number(e.amount || 0);
      totalExpense += amt;
      const cat = e.category || 'Other';
      categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + amt);
    }
  }
  const topCategories = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 4);

  // Study & Read-Later
  let cardsReviewed = 0;
  let cardsDueNow = 0;
  for (const card of flashcards.cards || []) {
    if (card.dueDate <= todayKey) cardsDueNow += 1;
    if (card.lastReviewedAt) {
      const revKey = formatDateKey(new Date(card.lastReviewedAt));
      if (revKey >= bounds.startKey && revKey <= bounds.endKey) {
        cardsReviewed += 1;
      }
    }
  }

  let articlesFinished = 0;
  for (const bm of bookmarks || []) {
    if (bm.status !== 'done' || !bm.finishedAt) continue;
    const finKey = formatDateKey(new Date(bm.finishedAt));
    if (finKey >= bounds.startKey && finKey <= bounds.endKey) {
      articlesFinished += 1;
    }
  }

  // Momentum score (0–100)
  const writingComponent =
    bounds.daysCount > 0
      ? Math.min(1, activeDaySet.size / Math.min(bounds.daysCount, period === 'last-30' ? 20 : 5))
      : 0;
  const taskComponent = combinedTotal > 0 ? Math.min(1, combinedDone / combinedTotal) : 0.5;
  const habitComponent = totalHabitTargets > 0 ? Math.min(1, totalHabitHits / totalHabitTargets) : 0.5;
  const momentumScore = Math.round(
    (writingComponent * 0.4 + taskComponent * 0.3 + habitComponent * 0.3) * 100
  );

  const momentumLabel: WeeklyReviewData['momentumLabel'] =
    momentumScore >= 80
      ? 'On Fire'
      : momentumScore >= 60
        ? 'Strong Momentum'
        : momentumScore >= 35
          ? 'Steady Progress'
          : 'Fresh Start';

  const suggestedTitle = `${bounds.periodTitle} — ${bounds.rangeLabel}`;

  return {
    period,
    periodTitle: bounds.periodTitle,
    rangeLabel: bounds.rangeLabel,
    startKey: bounds.startKey,
    endKey: bounds.endKey,
    daysCount: bounds.daysCount,
    suggestedTitle,
    notesWritten: periodNotes.length,
    activeDays: activeDaySet.size,
    totalWords,
    currentStreak,
    topTags,
    topNotebooks,
    highlightedNotes,
    noteTasksDone,
    noteTasksTotal,
    taskCompletionPct,
    completedItems,
    openItems,
    kanbanDone,
    kanbanInProgress,
    kanbanTodo,
    habitRows,
    overallHabitPct,
    timeBlockTotalHours,
    timeBlockByCategory,
    money: {
      currency: expenses.currency || '₹',
      entryCount,
      totalExpense,
      totalIncome,
      net: totalIncome - totalExpense,
      topCategories,
    },
    study: {
      cardsReviewed,
      cardsDueNow,
      totalCards: (flashcards.cards || []).length,
      streakDays: flashcards.streakDays || 0,
      articlesFinished,
    },
    momentumScore,
    momentumLabel,
  };
}

export function buildWeeklyReviewMarkdown(
  data: WeeklyReviewData,
  options: ReviewSectionOptions = DEFAULT_REVIEW_OPTIONS
): string {
  const lines: string[] = [];

  lines.push(`# ${data.periodTitle} — ${data.rangeLabel}`);
  lines.push('');
  lines.push(
    `> **Momentum Score:** ${data.momentumScore}/100 (${data.momentumLabel}) · **Streak:** ${data.currentStreak} days · **Active Days:** ${data.activeDays}/${data.daysCount} · **Notes:** ${data.notesWritten} (${data.totalWords.toLocaleString()} words)`
  );
  lines.push('');

  lines.push('## 📊 Period Scorecard');
  lines.push('');
  lines.push('| Metric | Result |');
  lines.push('| --- | --- |');
  lines.push(`| Notes Written | ${data.notesWritten} notes (${data.totalWords.toLocaleString()} words) |`);
  lines.push(`| Active Writing Days | ${data.activeDays} / ${data.daysCount} days |`);
  lines.push(`| Note Checklists Done | ${data.noteTasksDone} / ${data.noteTasksTotal} |`);
  lines.push(
    `| Kanban Tasks | ${data.kanbanDone} done · ${data.kanbanInProgress} in progress · ${data.kanbanTodo} to do |`
  );
  if (data.habitRows.length > 0) {
    lines.push(`| Habit Consistency | ${data.overallHabitPct}% |`);
  }
  if (data.timeBlockTotalHours > 0) {
    lines.push(`| Time Blocked | ${data.timeBlockTotalHours} hrs |`);
  }
  if (data.money.entryCount > 0) {
    lines.push(
      `| Net Cash Flow | ${formatMoney(data.money.currency, data.money.net)} (Spent ${formatMoney(data.money.currency, data.money.totalExpense)}) |`
    );
  }
  if (data.topTags.length > 0) {
    lines.push(
      `| Top Tags | ${data.topTags.map((t) => `#${escapeTableCell(t.name)} (${t.count})`).join(', ')} |`
    );
  }
  lines.push('');

  if (options.includeTasks && (data.completedItems.length > 0 || data.openItems.length > 0)) {
    lines.push('## ✅ Tasks & Wins');
    lines.push('');
    if (data.completedItems.length > 0) {
      lines.push('### Completed');
      for (const item of data.completedItems) {
        lines.push(`- [x] ${item}`);
      }
      lines.push('');
    }
    if (data.openItems.length > 0) {
      lines.push('### Open / Carry Forward');
      for (const item of data.openItems) {
        lines.push(`- [ ] ${item}`);
      }
      lines.push('');
    }
  }

  if (options.includeHabits && data.habitRows.length > 0) {
    lines.push('## 🔥 Habits Consistency');
    lines.push('');
    lines.push('| Habit | Hits | Rate |');
    lines.push('| --- | --- | --- |');
    for (const row of data.habitRows) {
      lines.push(
        `| ${escapeTableCell(`${row.emoji} ${row.name}`)} | ${row.hits} / ${row.target} | ${row.pct}% |`
      );
    }
    lines.push('');
  }

  if (options.includeTimeBlocks && data.timeBlockTotalHours > 0) {
    lines.push('## ⏱️ Time Blocks Summary');
    lines.push('');
    const labels: Array<[TimeBlockCategory, string]> = [
      ['deep', 'Deep Work'],
      ['meeting', 'Meetings'],
      ['learning', 'Learning'],
      ['admin', 'Admin'],
      ['break', 'Breaks'],
    ];
    for (const [cat, label] of labels) {
      const hrs = data.timeBlockByCategory[cat];
      if (hrs > 0) {
        lines.push(`- **${label}:** ${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`);
      }
    }
    lines.push('');
  }

  if (options.includeMoney && data.money.entryCount > 0) {
    lines.push('## 💸 Money Snapshot');
    lines.push('');
    lines.push(`- **Spent:** ${formatMoney(data.money.currency, data.money.totalExpense)}`);
    lines.push(`- **Income:** ${formatMoney(data.money.currency, data.money.totalIncome)}`);
    lines.push(`- **Net:** ${formatMoney(data.money.currency, data.money.net)}`);
    if (data.money.topCategories.length > 0) {
      lines.push(
        `- **Top Categories:** ${data.money.topCategories
          .map((c) => `${c.category} (${formatMoney(data.money.currency, c.amount)})`)
          .join(', ')}`
      );
    }
    lines.push('');
  }

  if (
    options.includeStudy &&
    (data.study.cardsReviewed > 0 ||
      data.study.articlesFinished > 0 ||
      data.study.cardsDueNow > 0)
  ) {
    lines.push('## 🎓 Study & Reading');
    lines.push('');
    lines.push(
      `- **Flashcards Reviewed:** ${data.study.cardsReviewed} (${data.study.cardsDueNow} due now · ${data.study.totalCards} total)`
    );
    lines.push(`- **Articles Finished:** ${data.study.articlesFinished}`);
    lines.push(`- **Study Streak:** ${data.study.streakDays} days`);
    lines.push('');
  }

  if (options.includeNotesIndex && data.highlightedNotes.length > 0) {
    lines.push('## 📝 Notes Written');
    lines.push('');
    for (const note of data.highlightedNotes) {
      const safeTitle = note.title.replace(/\]\]/g, '] ]');
      lines.push(
        `- ${note.icon} [[${safeTitle}]] · *${note.dateKey}* (${note.words} words)`
      );
    }
    lines.push('');
  }

  if (options.includePrompts) {
    lines.push('## 🧭 Reflection & Next Week Plan');
    lines.push('');
    lines.push('### 🏆 Top 3 Wins');
    lines.push('1. ');
    lines.push('2. ');
    lines.push('3. ');
    lines.push('');
    lines.push('### 🧠 What Slowed Me Down / Lessons');
    lines.push('- ');
    lines.push('');
    lines.push('### 🎯 Top 3 Priorities for Next Week');
    lines.push('- [ ] ');
    lines.push('- [ ] ');
    lines.push('- [ ] ');
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
