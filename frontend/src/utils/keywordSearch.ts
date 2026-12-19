import type { Note } from '../types';
import {
  extractRawHtml,
  isChunkedContent,
  isHtmlDocument,
} from './htmlImport';
import { isEncryptedContent } from './noteCrypto';

export interface KeywordSearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
}

export interface KeywordExcerpt {
  id: string;
  lineNumber: number;
  text: string;
  matchCount: number;
}

export interface KeywordNoteMatch {
  note: Note;
  isHtml: boolean;
  isEncrypted: boolean;
  totalMatches: number;
  titleMatches: number;
  bodyMatches: number;
  checklistMatches: { text: string; completed: boolean }[];
  matchedTags: string[];
  folderMatched: boolean;
  excerpts: KeywordExcerpt[];
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export const DAILY_NOTES_RECENT_KEYWORDS_KEY = 'daily-notes-recent-keywords-v1';
const MAX_RECENT_KEYWORDS = 8;
const MAX_EXCERPTS_PER_NOTE = 50;
const EXCERPT_CONTEXT_RADIUS = 75;

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildKeywordRegex(
  query: string,
  opts?: KeywordSearchOptions
): RegExp | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const escaped = escapeRegExp(trimmed);
  let pattern = escaped;

  if (opts?.wholeWord) {
    const startsWithWord = /^\w/.test(trimmed);
    const endsWithWord = /\w$/.test(trimmed);
    const prefix = startsWithWord ? '\\b' : '';
    const suffix = endsWithWord ? '\\b' : '';
    pattern = `${prefix}${escaped}${suffix}`;
  }

  const flags = opts?.caseSensitive ? 'g' : 'gi';
  return new RegExp(pattern, flags);
}

export function splitHighlightSegments(
  text: string,
  query: string,
  opts?: KeywordSearchOptions
): HighlightSegment[] {
  if (!text) return [];
  const regex = buildKeywordRegex(query, opts);
  if (!regex) return [{ text, match: false }];

  const segments: HighlightSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex++;
      continue;
    }
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), match: false });
    }
    segments.push({ text: match[0], match: true });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), match: false });
  }

  return segments.length > 0 ? segments : [{ text, match: false }];
}

export function countKeywordOccurrences(
  text: string,
  query: string,
  opts?: KeywordSearchOptions
): number {
  if (!text) return 0;
  const regex = buildKeywordRegex(query, opts);
  if (!regex) return 0;

  let count = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex++;
      continue;
    }
    count++;
  }
  return count;
}

function stripHtmlToPlainText(rawHtml: string): string {
  return rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|header|footer|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function cleanMarkdownLine(line: string): string {
  return line
    .replace(/^:::toggle\s*/i, '')
    .replace(/^:::$/, '')
    .replace(/^>\s*\[!(info|note|tip|warning|important)\]\s*/i, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[\[([^\]\n]+)\]\]/g, '$1')
    .replace(/^\s*#{1,6}\s+/, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, '')
    .replace(/^\s*[-*+]\s+/, '')
    .replace(/^\s*>\s?/, '')
    .replace(/(\*\*|__|~~)/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function extractSearchablePlainText(content: string): {
  text: string;
  isHtml: boolean;
  isEncrypted: boolean;
} {
  if (!content) {
    return { text: '', isHtml: false, isEncrypted: false };
  }

  if (isEncryptedContent(content)) {
    return { text: '', isHtml: false, isEncrypted: true };
  }

  const chunked = isChunkedContent(content);
  const withoutChunkMarker = chunked
    ? content.replace(/<!--DAILY_NOTES_CHUNKED:[\s\S]*?-->/g, ' ')
    : content;

  const isHtml = isHtmlDocument(content);
  if (isHtml) {
    const rawHtml = extractRawHtml(withoutChunkMarker);
    return {
      text: stripHtmlToPlainText(rawHtml),
      isHtml: true,
      isEncrypted: false,
    };
  }

  return {
    text: withoutChunkMarker,
    isHtml: false,
    isEncrypted: false,
  };
}

function buildCenteredExcerpt(
  lineText: string,
  firstMatchIndex: number,
  matchLength: number
): string {
  const maxWindow = EXCERPT_CONTEXT_RADIUS * 2 + matchLength;
  if (lineText.length <= maxWindow + 20) {
    return lineText;
  }

  const start = Math.max(0, firstMatchIndex - EXCERPT_CONTEXT_RADIUS);
  const end = Math.min(
    lineText.length,
    firstMatchIndex + matchLength + EXCERPT_CONTEXT_RADIUS
  );

  let snippet = lineText.slice(start, end).trim();
  if (start > 0) snippet = `…${snippet}`;
  if (end < lineText.length) snippet = `${snippet}…`;
  return snippet;
}

export function findKeywordMatchesInNotes(
  notes: Note[],
  query: string,
  opts?: KeywordSearchOptions
): KeywordNoteMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  if (!buildKeywordRegex(trimmed, opts)) return [];

  const results: KeywordNoteMatch[] = [];

  for (const note of notes) {
    const titleMatches = countKeywordOccurrences(note.title || '', trimmed, opts);
    const { text: extractedText, isHtml, isEncrypted } = extractSearchablePlainText(
      note.content || ''
    );

    let bodyMatches = 0;
    const excerpts: KeywordExcerpt[] = [];

    if (!isEncrypted && extractedText) {
      const lines = extractedText.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i];
        if (!rawLine.trim()) continue;
        const displayLine = isHtml ? rawLine.trim() : cleanMarkdownLine(rawLine);
        if (!displayLine) continue;

        const lineRegex = buildKeywordRegex(trimmed, opts);
        if (!lineRegex) continue;

        const firstMatch = lineRegex.exec(displayLine);
        if (!firstMatch || firstMatch[0].length === 0) continue;

        let lineMatchCount = 1;
        let nextMatch: RegExpExecArray | null;
        while ((nextMatch = lineRegex.exec(displayLine)) !== null) {
          if (nextMatch[0].length === 0) {
            lineRegex.lastIndex++;
            continue;
          }
          lineMatchCount++;
        }

        bodyMatches += lineMatchCount;

        if (excerpts.length < MAX_EXCERPTS_PER_NOTE) {
          const excerptText = buildCenteredExcerpt(
            displayLine,
            firstMatch.index,
            firstMatch[0].length
          );
          excerpts.push({
            id: `${note.id}-l${i + 1}`,
            lineNumber: i + 1,
            text: excerptText,
            matchCount: lineMatchCount,
          });
        }
      }
    }

    const checklistMatches: { text: string; completed: boolean }[] = [];
    let checklistCount = 0;
    if (!isEncrypted && Array.isArray(note.checklistItems)) {
      for (const item of note.checklistItems) {
        const cnt = countKeywordOccurrences(item.text || '', trimmed, opts);
        if (cnt > 0) {
          checklistCount += cnt;
          checklistMatches.push({
            text: item.text,
            completed: Boolean(item.completed),
          });
        }
      }
    }

    const matchedTags: string[] = [];
    if (Array.isArray(note.tags)) {
      for (const nt of note.tags) {
        const tagName = nt.tag?.name || '';
        if (tagName && countKeywordOccurrences(tagName, trimmed, opts) > 0) {
          matchedTags.push(tagName);
        }
      }
    }

    const folderMatched = Boolean(
      note.folder?.name &&
        countKeywordOccurrences(note.folder.name, trimmed, opts) > 0
    );

    const totalMatches =
      titleMatches +
      bodyMatches +
      checklistCount +
      matchedTags.length +
      (folderMatched ? 1 : 0);

    if (totalMatches > 0) {
      results.push({
        note,
        isHtml,
        isEncrypted,
        totalMatches,
        titleMatches,
        bodyMatches,
        checklistMatches,
        matchedTags,
        folderMatched,
        excerpts,
      });
    }
  }

  return results;
}

export function loadRecentKeywords(): string[] {
  try {
    const raw = localStorage.getItem(DAILY_NOTES_RECENT_KEYWORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_KEYWORDS);
  } catch {
    return [];
  }
}

export function saveRecentKeyword(query: string): string[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return loadRecentKeywords();

  const existing = loadRecentKeywords();
  const deduped = [
    trimmed,
    ...existing.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
  ].slice(0, MAX_RECENT_KEYWORDS);

  try {
    localStorage.setItem(DAILY_NOTES_RECENT_KEYWORDS_KEY, JSON.stringify(deduped));
  } catch {
    // ignore storage errors
  }
  return deduped;
}

export function clearRecentKeywords(): void {
  try {
    localStorage.removeItem(DAILY_NOTES_RECENT_KEYWORDS_KEY);
  } catch {
    // ignore storage errors
  }
}
