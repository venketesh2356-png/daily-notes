import type { ChecklistItem, Note } from '../types';
import { isHtmlDocument } from './htmlImport';
import { isEncryptedContent } from './noteCrypto';
import { getNoteTemplates, type NoteTemplate } from './templates';

export interface RolloverTask {
  id: string;
  text: string;
  source: 'checklist' | 'inline';
  sourceNoteId: number;
  sourceNoteTitle: string;
  sourceDateKey: string;
}

export interface RolloverSummary {
  tasks: RolloverTask[];
  sourceDateKey: string | null;
  sourceDateLabel: string;
}

export function toLocalDateKey(input: string | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    return `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, '0')}-${String(fallback.getDate()).padStart(2, '0')}`;
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isNoteFromToday(note: Pick<Note, 'noteDate'>, now = new Date()): boolean {
  return toLocalDateKey(note.noteDate) === toLocalDateKey(now);
}

function parseLocalDateKeyToUtcMs(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return Date.now();
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function formatSourceDateLabel(dateKey: string, now = new Date()): string {
  const todayKey = toLocalDateKey(now);
  const diffDays = Math.round(
    (parseLocalDateKeyToUtcMs(todayKey) - parseLocalDateKeyToUtcMs(dateKey)) / 86_400_000
  );
  if (diffDays === 1) return 'Yesterday';
  if (diffDays === 0) return 'Today';

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const localDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return localDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function normalizeTaskText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function extractUncheckedInlineTasks(content: string): string[] {
  if (!content || isHtmlDocument(content) || isEncryptedContent(content)) {
    return [];
  }

  const lines = content.split(/\r?\n/);
  const tasks: string[] = [];
  let inFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = /^\s*[-*+]\s+\[ \]\s+(.+)$/.exec(rawLine);
    if (match) {
      const text = match[1].trim();
      if (text) tasks.push(text);
    }
  }

  return tasks;
}

function extractAllInlineTasksNormalized(content: string): string[] {
  if (!content || isHtmlDocument(content) || isEncryptedContent(content)) {
    return [];
  }
  const lines = content.split(/\r?\n/);
  const results: string[] = [];
  let inFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^\s*[-*+]\s+\[[ xX]\]\s+(.+)$/.exec(rawLine);
    if (match) {
      const norm = normalizeTaskText(match[1]);
      if (norm) results.push(norm);
    }
  }
  return results;
}

export function findPreviousUnfinishedTasks(
  allNotes: Note[],
  todayNote?: Pick<Note, 'id' | 'content' | 'checklistItems'> | null,
  lookbackDays = 7,
  now = new Date()
): RolloverSummary {
  const todayKey = toLocalDateKey(now);
  const todayUtcMs = parseLocalDateKeyToUtcMs(todayKey);

  // Exclude tasks already present in today's note (checked or unchecked)
  const existingTodayTasks = new Set<string>();
  if (todayNote) {
    for (const ci of todayNote.checklistItems ?? []) {
      const norm = normalizeTaskText(ci.text || '');
      if (norm) existingTodayTasks.add(norm);
    }
    for (const normInline of extractAllInlineTasksNormalized(todayNote.content || '')) {
      existingTodayTasks.add(normInline);
    }
  }

  const byDateKey = new Map<string, Note[]>();
  for (const note of allNotes) {
    if (note.isTrashed || note.isArchived) continue;
    if (todayNote && note.id === todayNote.id) continue;
    if (isHtmlDocument(note.content || '') || isEncryptedContent(note.content || '')) {
      continue;
    }

    const key = toLocalDateKey(note.noteDate);
    if (key >= todayKey) continue;

    const ageDays = Math.round((todayUtcMs - parseLocalDateKeyToUtcMs(key)) / 86_400_000);
    if (ageDays < 1 || ageDays > lookbackDays) continue;

    const bucket = byDateKey.get(key) ?? [];
    bucket.push(note);
    byDateKey.set(key, bucket);
  }

  const sortedDateKeys = Array.from(byDateKey.keys()).sort((a, b) =>
    b.localeCompare(a)
  );

  for (const dateKey of sortedDateKeys) {
    const dayNotes = byDateKey.get(dateKey) ?? [];
    const seen = new Set<string>();
    const tasks: RolloverTask[] = [];

    for (const note of dayNotes) {
      const sourceTitle = note.title?.trim() || 'Untitled Note';

      for (const ci of note.checklistItems ?? []) {
        if (ci.completed) continue;
        const text = (ci.text || '').trim();
        const norm = normalizeTaskText(text);
        if (!norm || existingTodayTasks.has(norm) || seen.has(norm)) continue;
        seen.add(norm);
        tasks.push({
          id: `cl-${note.id}-${norm.slice(0, 24)}-${tasks.length}`,
          text,
          source: 'checklist',
          sourceNoteId: note.id,
          sourceNoteTitle: sourceTitle,
          sourceDateKey: dateKey,
        });
      }

      for (const inlineText of extractUncheckedInlineTasks(note.content || '')) {
        const norm = normalizeTaskText(inlineText);
        if (!norm || existingTodayTasks.has(norm) || seen.has(norm)) continue;
        seen.add(norm);
        tasks.push({
          id: `in-${note.id}-${norm.slice(0, 24)}-${tasks.length}`,
          text: inlineText,
          source: 'inline',
          sourceNoteId: note.id,
          sourceNoteTitle: sourceTitle,
          sourceDateKey: dateKey,
        });
      }
    }

    if (tasks.length > 0) {
      return {
        tasks,
        sourceDateKey: dateKey,
        sourceDateLabel: formatSourceDateLabel(dateKey, now),
      };
    }
  }

  return {
    tasks: [],
    sourceDateKey: null,
    sourceDateLabel: '',
  };
}

export function mergeRolloverTasksIntoNote(
  note: { content: string; checklistItems: ChecklistItem[] },
  tasksToPull: RolloverTask[],
  sourceDateLabel: string
): {
  content: string;
  checklistItems: ChecklistItem[];
  pulledChecklist: number;
  pulledInline: number;
} {
  const existingChecklist = [...(note.checklistItems ?? [])];
  const existingChecklistNorms = new Set(
    existingChecklist.map((c) => normalizeTaskText(c.text || ''))
  );
  const existingInlineNorms = new Set(
    extractAllInlineTasksNormalized(note.content || '')
  );

  let pulledChecklist = 0;
  let pulledInline = 0;
  const newInlineLines: string[] = [];

  for (const task of tasksToPull) {
    const norm = normalizeTaskText(task.text);
    if (!norm) continue;

    if (task.source === 'checklist') {
      if (existingChecklistNorms.has(norm)) continue;
      existingChecklistNorms.add(norm);
      existingChecklist.push({
        text: task.text.trim(),
        completed: false,
        position: existingChecklist.length,
      });
      pulledChecklist += 1;
    } else {
      if (existingInlineNorms.has(norm)) continue;
      existingInlineNorms.add(norm);
      newInlineLines.push(`- [ ] ${task.text.trim()}`);
      pulledInline += 1;
    }
  }

  let nextContent = note.content || '';
  if (newInlineLines.length > 0) {
    const blockText = newInlineLines.join('\n');
    const headingRegex = /^##\s+Carried Over(?:\s*\([^)]*\))?\s*$/m;
    const match = headingRegex.exec(nextContent);
    if (match) {
      const insertAt = match.index + match[0].length;
      const before = nextContent.slice(0, insertAt);
      const after = nextContent.slice(insertAt);
      nextContent = `${before}\n${blockText}${after.startsWith('\n') ? after : `\n${after}`}`;
    } else {
      const trimmedEnd = nextContent.trimEnd();
      const section = `## Carried Over (${sourceDateLabel})\n${blockText}\n`;
      nextContent = trimmedEnd ? `${trimmedEnd}\n\n${section}` : section;
    }
  }

  return {
    content: nextContent,
    checklistItems: existingChecklist,
    pulledChecklist,
    pulledInline,
  };
}

export function buildDailyJournalTemplate(): NoteTemplate {
  const templates = getNoteTemplates();
  const daily = templates.find((t) => t.id === 'daily-journal');
  if (daily) return daily;

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return {
    id: 'daily-journal',
    name: 'Daily Journal',
    category: 'Core',
    description: 'Intentions, focus blocks, and reflection',
    icon: '☀️',
    title: `Daily Note — ${todayLabel}`,
    content: `## Morning Intentions\n- \n\n## Focus & Log\n- \n\n## End-of-Day Reflection\n- **Wins:** \n- **Carry-over:** \n`,
    checklistItems: [
      { text: 'Review top 3 priorities', completed: false },
      { text: 'Deep work block (90 mins)', completed: false },
    ],
  };
}

function autoCreateKey(userId: number, todayKey: string): string {
  return `daily-notes-auto-journal-v1:${userId}:${todayKey}`;
}

export function hasAutoCreatedToday(userId: number, todayKey: string): boolean {
  try {
    return sessionStorage.getItem(autoCreateKey(userId, todayKey)) === '1';
  } catch {
    return false;
  }
}

export function markAutoCreatedToday(userId: number, todayKey: string): void {
  try {
    sessionStorage.setItem(autoCreateKey(userId, todayKey), '1');
  } catch {
    // ignore storage errors
  }
}

function rolloverDismissKey(
  userId: number | undefined,
  todayKey: string,
  sourceDateKey: string
): string {
  return `daily-notes-rollover-dismissed-v1:${userId ?? 0}:${todayKey}:${sourceDateKey}`;
}

export function isRolloverDismissedToday(
  userId: number | undefined,
  todayKey: string,
  sourceDateKey: string
): boolean {
  try {
    return sessionStorage.getItem(rolloverDismissKey(userId, todayKey, sourceDateKey)) === '1';
  } catch {
    return false;
  }
}

export function dismissRolloverToday(
  userId: number | undefined,
  todayKey: string,
  sourceDateKey: string
): void {
  try {
    sessionStorage.setItem(rolloverDismissKey(userId, todayKey, sourceDateKey), '1');
  } catch {
    // ignore storage errors
  }
}
