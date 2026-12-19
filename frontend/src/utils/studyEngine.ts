import type { Note } from '../types';
import type {
  FlashcardItem,
  FlashcardRating,
  FlashcardState,
} from '../types/workspace';
import { isHtmlDocument } from './htmlImport';
import { isEncryptedContent } from './noteCrypto';

let studyIdCounter = 0;

export function makeStudyId(prefix: string): string {
  studyIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${studyIdCounter.toString(36)}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  const utcMs = match
    ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : Date.now();
  const next = new Date(utcMs + days * 86_400_000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysFromToday(dateKey: string, todayKey: string): number {
  const parse = (key: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    return m
      ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
      : Date.now();
  };
  return Math.round((parse(dateKey) - parse(todayKey)) / 86_400_000);
}

export function scheduleFlashcard(
  card: FlashcardItem,
  rating: FlashcardRating,
  todayKey: string
): FlashcardItem {
  const prevReps = card.repetitions;
  const prevInterval = card.intervalDays;
  const prevEase = card.easeFactor || 2.5;

  let repetitions: number;
  let intervalDays: number;
  let easeFactor = prevEase;

  if (rating === 'again') {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, prevEase - 0.2);
  } else if (rating === 'hard') {
    repetitions = Math.max(1, prevReps);
    intervalDays =
      prevReps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    easeFactor = Math.max(1.3, prevEase - 0.15);
  } else if (rating === 'good') {
    repetitions = prevReps + 1;
    intervalDays =
      prevReps === 0
        ? 1
        : prevReps === 1
          ? 6
          : Math.max(1, Math.round(prevInterval * prevEase));
  } else {
    repetitions = prevReps + 1;
    intervalDays =
      prevReps === 0
        ? 4
        : prevReps === 1
          ? 8
          : Math.max(2, Math.round(prevInterval * prevEase * 1.3));
    easeFactor = Math.min(3.2, prevEase + 0.15);
  }

  return {
    ...card,
    repetitions,
    intervalDays,
    easeFactor: Math.round(easeFactor * 100) / 100,
    dueDate: addDaysToDateKey(todayKey, intervalDays),
    lastReviewedAt: new Date().toISOString(),
  };
}

function formatIntervalLabel(days: number): string {
  if (days < 30) return `${days}d`;
  if (days < 365) {
    const months = Math.round((days / 30) * 10) / 10;
    return `${months}mo`;
  }
  const years = Math.round((days / 365) * 10) / 10;
  return `${years}y`;
}

export function previewNextIntervals(
  card: FlashcardItem,
  todayKey: string
): Record<FlashcardRating, string> {
  return {
    again: formatIntervalLabel(scheduleFlashcard(card, 'again', todayKey).intervalDays),
    hard: formatIntervalLabel(scheduleFlashcard(card, 'hard', todayKey).intervalDays),
    good: formatIntervalLabel(scheduleFlashcard(card, 'good', todayKey).intervalDays),
    easy: formatIntervalLabel(scheduleFlashcard(card, 'easy', todayKey).intervalDays),
  };
}

export function updateStudyStreak(
  state: FlashcardState,
  todayKey: string
): { streakDays: number; lastStudyDate: string } {
  if (state.lastStudyDate === todayKey) {
    return {
      streakDays: Math.max(1, state.streakDays),
      lastStudyDate: todayKey,
    };
  }
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  if (state.lastStudyDate === yesterdayKey) {
    return {
      streakDays: Math.max(0, state.streakDays) + 1,
      lastStudyDate: todayKey,
    };
  }
  return {
    streakDays: 1,
    lastStudyDate: todayKey,
  };
}

function cleanLinePrefix(line: string): string {
  return line
    .trim()
    .replace(/^[-*+]\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .trim();
}

export function extractFlashcardsFromNotes(
  notes: Note[],
  existingCards: FlashcardItem[],
  todayKey: string
): FlashcardItem[] {
  const seenFronts = new Set(
    existingCards.map((c) => c.front.trim().toLowerCase()).filter(Boolean)
  );
  const extracted: FlashcardItem[] = [];
  const nowIso = new Date().toISOString();

  const pushCard = (frontRaw: string, backRaw: string, note: Note) => {
    const front = frontRaw.trim();
    const back = backRaw.trim();
    if (front.length < 2 || back.length < 2) return;
    const norm = front.toLowerCase();
    if (seenFronts.has(norm)) return;
    seenFronts.add(norm);

    extracted.push({
      id: makeStudyId('fc'),
      deck: note.folder?.name?.trim() || note.title?.trim() || 'Notes',
      front,
      back,
      sourceNoteId: note.id,
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      dueDate: todayKey,
      createdAt: nowIso,
    });
  };

  for (const note of notes) {
    if (!note.content || isHtmlDocument(note.content) || isEncryptedContent(note.content)) {
      continue;
    }

    const lines = note.content.split(/\r?\n/);
    let inFence = false;
    let pendingQuestion: string | null = null;

    for (let i = 0; i < lines.length; i += 1) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (trimmed.startsWith('```')) {
        inFence = !inFence;
        pendingQuestion = null;
        continue;
      }
      if (inFence || !trimmed) {
        continue;
      }

      const cleaned = cleanLinePrefix(trimmed);

      const qMatch = /^(?:\*\*)?Q:\s*(.+?)(?:\*\*)?$/i.exec(cleaned);
      if (qMatch) {
        pendingQuestion = qMatch[1].replace(/\*\*$/g, '').trim();
        continue;
      }

      const aMatch = /^(?:\*\*)?A:\s*(.+?)(?:\*\*)?$/i.exec(cleaned);
      if (aMatch && pendingQuestion) {
        const answer = aMatch[1].replace(/\*\*$/g, '').trim();
        pushCard(pendingQuestion, answer, note);
        pendingQuestion = null;
        continue;
      }

      pendingQuestion = null;

      // Single-line "Term :: Definition" format (avoid URL false positives)
      if (cleaned.includes('::') && !/https?:\/\//i.test(cleaned)) {
        const sepIdx = cleaned.indexOf('::');
        const left = cleaned.slice(0, sepIdx).replace(/^\*\*|\*\*$/g, '').trim();
        const right = cleaned.slice(sepIdx + 2).replace(/^\*\*|\*\*$/g, '').trim();
        if (left && right && !cleaned.includes(':::')) {
          pushCard(left, right, note);
        }
      }
    }
  }

  return extracted;
}
