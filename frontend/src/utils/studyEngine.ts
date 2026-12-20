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

export type FlashcardSourcePattern =
  | 'qa'
  | 'colon'
  | 'toggle'
  | 'bold-bullet'
  | 'heading';

export interface FlashcardCandidate {
  id: string;
  front: string;
  back: string;
  deck: string;
  sourceNoteId: number;
  sourceNoteTitle: string;
  pattern: FlashcardSourcePattern;
  alreadyExists: boolean;
}

export interface SmartExtractOptions {
  includeQa?: boolean;
  includeToggles?: boolean;
  includeBoldBullets?: boolean;
  includeHeadings?: boolean;
}

const IGNORED_HEADINGS = new Set([
  'notes',
  'note',
  'summary',
  'overview',
  'links',
  'references',
  'checklist',
  'tasks',
  'todo',
  'to-do',
  'table of contents',
  'highlights',
  'key takeaways',
  'agenda',
  'action items',
]);

const PATTERN_PRIORITY: Record<FlashcardSourcePattern, number> = {
  qa: 5,
  colon: 4,
  toggle: 3,
  'bold-bullet': 2,
  heading: 1,
};

function cleanLinePrefix(line: string): string {
  return line
    .trim()
    .replace(/^[-*+]\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .trim();
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[\[([^\]\n]+)\]\]/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/~~([^~\n]+)~~/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, '')
    .replace(/^\s*[-*+]\s+/, '')
    .replace(/^\s*>\s?/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen).trimEnd();
  const lastSpace = sliced.lastIndexOf(' ');
  return `${lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced}…`;
}

export function extractSmartFlashcardCandidates(
  notes: Note[],
  existingCards: FlashcardItem[],
  opts?: SmartExtractOptions
): FlashcardCandidate[] {
  const includeQa = opts?.includeQa ?? true;
  const includeToggles = opts?.includeToggles ?? true;
  const includeBoldBullets = opts?.includeBoldBullets ?? true;
  const includeHeadings = opts?.includeHeadings ?? true;

  const existingFronts = new Set(
    existingCards.map((c) => c.front.trim().toLowerCase()).filter(Boolean)
  );
  const byNormFront = new Map<string, FlashcardCandidate>();

  const registerCandidate = (
    frontRaw: string,
    backRaw: string,
    note: Note,
    pattern: FlashcardSourcePattern,
    maxBack = 450
  ) => {
    const front = stripInlineMarkdown(frontRaw).replace(/[:\s]+$/, '').trim();
    const back = truncateText(stripInlineMarkdown(backRaw), maxBack);
    if (front.length < 2 || front.length > 160 || back.length < 2) return;
    if (/^https?:\/\//i.test(front)) return;

    const norm = front.toLowerCase();
    const prev = byNormFront.get(norm);
    if (prev && PATTERN_PRIORITY[prev.pattern] >= PATTERN_PRIORITY[pattern]) {
      return;
    }

    byNormFront.set(norm, {
      id: prev?.id ?? makeStudyId('cand'),
      front,
      back,
      deck: note.folder?.name?.trim() || note.title?.trim() || 'Notes',
      sourceNoteId: note.id,
      sourceNoteTitle: note.title?.trim() || 'Untitled Note',
      pattern,
      alreadyExists: existingFronts.has(norm),
    });
  };

  for (const note of notes) {
    if (
      !note.content ||
      isHtmlDocument(note.content) ||
      isEncryptedContent(note.content)
    ) {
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
      if (inFence) continue;

      // Collapsible toggle block: :::toggle Title ... :::
      const toggleMatch = /^:::toggle(?:\s+(.*))?$/.exec(trimmed);
      if (toggleMatch) {
        pendingQuestion = null;
        const toggleTitle = (toggleMatch[1] || '').trim();
        const bodyLines: string[] = [];
        let j = i + 1;
        while (j < lines.length && lines[j].trim() !== ':::') {
          const inner = lines[j].trim();
          if (inner && !inner.startsWith('```')) {
            bodyLines.push(stripInlineMarkdown(inner));
          }
          j += 1;
        }
        if (j < lines.length && lines[j].trim() === ':::') {
          i = j;
        } else {
          i = j - 1;
        }
        if (includeToggles && toggleTitle && bodyLines.length > 0) {
          const joined = bodyLines.filter(Boolean).join(' — ');
          if (joined.length >= 4) {
            registerCandidate(toggleTitle, joined, note, 'toggle', 450);
          }
        }
        continue;
      }

      if (!trimmed) {
        pendingQuestion = null;
        continue;
      }

      // Headings (H1-H4) followed by 1-4 body lines
      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (headingMatch) {
        pendingQuestion = null;
        if (includeHeadings) {
          const rawHeading = headingMatch[2].trim();
          const cleanHeading = stripInlineMarkdown(rawHeading);
          const headingLower = cleanHeading.toLowerCase();
          if (
            cleanHeading.length >= 3 &&
            cleanHeading.length <= 120 &&
            !IGNORED_HEADINGS.has(headingLower) &&
            !/https?:\/\//i.test(rawHeading)
          ) {
            const paraLines: string[] = [];
            let j = i + 1;
            let skippedBlank = false;
            while (j < lines.length && paraLines.length < 4) {
              const nextTrim = lines[j].trim();
              if (!nextTrim) {
                if (paraLines.length > 0) break;
                if (skippedBlank) break;
                skippedBlank = true;
                j += 1;
                continue;
              }
              if (
                /^#{1,4}\s+/.test(nextTrim) ||
                nextTrim.startsWith('```') ||
                nextTrim.startsWith(':::') ||
                /^[-*+]\s+\[[ xX]\]/.test(nextTrim) ||
                /^!\[/.test(nextTrim) ||
                /^\|/.test(nextTrim) ||
                /^(?:-{3,}|\*{3,}|_{3,})$/.test(nextTrim)
              ) {
                break;
              }
              const cleanedBody = stripInlineMarkdown(nextTrim);
              if (cleanedBody && !/^https?:\/\//i.test(cleanedBody)) {
                paraLines.push(cleanedBody);
              }
              j += 1;
            }
            const combined = paraLines.join(' ');
            if (combined.length >= 12) {
              registerCandidate(cleanHeading, combined, note, 'heading', 360);
            }
          }
        }
        continue;
      }

      const cleaned = cleanLinePrefix(trimmed);

      // Explicit Q: / A: pairs
      if (includeQa) {
        const qMatch = /^(?:\*\*)?Q:\s*(.+?)(?:\*\*)?$/i.exec(cleaned);
        if (qMatch) {
          pendingQuestion = qMatch[1].replace(/\*\*$/g, '').trim();
          continue;
        }

        const aMatch = /^(?:\*\*)?A:\s*(.+?)(?:\*\*)?$/i.exec(cleaned);
        if (aMatch && pendingQuestion) {
          const answer = aMatch[1].replace(/\*\*$/g, '').trim();
          registerCandidate(pendingQuestion, answer, note, 'qa', 450);
          pendingQuestion = null;
          continue;
        }
      }

      pendingQuestion = null;

      // Single-line "Term :: Definition" format (avoid URL false positives)
      if (includeQa && cleaned.includes('::') && !/https?:\/\//i.test(cleaned)) {
        const sepIdx = cleaned.indexOf('::');
        const left = cleaned.slice(0, sepIdx).replace(/^\*\*|\*\*$/g, '').trim();
        const right = cleaned.slice(sepIdx + 2).replace(/^\*\*|\*\*$/g, '').trim();
        if (left && right && !cleaned.includes(':::')) {
          registerCandidate(left, right, note, 'colon', 450);
          continue;
        }
      }

      // Bold bullet/term definition: "- **Term**: explanation" or "**Term** — explanation"
      if (includeBoldBullets) {
        const boldMatch =
          /^(?:[-*+]|\d+\.)?\s*\*\*([^*\n]{2,120}?)\*\*\s*(?::|—|–|-)\s*(.+)$/.exec(
            trimmed
          );
        if (boldMatch) {
          const term = boldMatch[1].replace(/[:\s]+$/, '').trim();
          const def = boldMatch[2].trim();
          const termLower = term.toLowerCase();
          if (
            term.length >= 2 &&
            termLower !== 'q' &&
            termLower !== 'a' &&
            termLower !== 'question' &&
            termLower !== 'answer' &&
            def.length >= 6
          ) {
            registerCandidate(term, def, note, 'bold-bullet', 450);
          }
        }
      }
    }
  }

  return Array.from(byNormFront.values());
}

export function candidatesToFlashcards(
  candidates: FlashcardCandidate[],
  todayKey: string,
  deckOverride?: string
): FlashcardItem[] {
  const nowIso = new Date().toISOString();
  const cleanOverride = deckOverride?.trim();
  return candidates.map((c) => ({
    id: makeStudyId('fc'),
    deck: cleanOverride || c.deck || 'General',
    front: c.front.trim(),
    back: c.back.trim(),
    sourceNoteId: c.sourceNoteId,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueDate: todayKey,
    createdAt: nowIso,
  }));
}

export function extractFlashcardsFromNotes(
  notes: Note[],
  existingCards: FlashcardItem[],
  todayKey: string
): FlashcardItem[] {
  const candidates = extractSmartFlashcardCandidates(notes, existingCards).filter(
    (c) => !c.alreadyExists
  );
  return candidatesToFlashcards(candidates, todayKey);
}
