import type { NavView } from '../types';

export interface NavEntry {
  view: NavView;
  folderId: number | 'unfiled' | null;
  tagId: number | null;
  noteId: number | null;
}

export const DEFAULT_NAV_ENTRY: NavEntry = {
  view: 'hub',
  folderId: null,
  tagId: null,
  noteId: null,
};

export const OS_FULL_VIEWS: ReadonlySet<NavView> = new Set<NavView>([
  'hub',
  'search',
  'files',
  'board',
  'canvas',
  'graph',
  'study',
  'vault',
  'finance',
  'toolkit',
  'calendar',
  'insights',
]);

export const VALID_VIEWS: ReadonlySet<NavView> = new Set<NavView>([
  'hub',
  'search',
  'today',
  'all',
  'html',
  'files',
  'favorites',
  'folder',
  'tag',
  'board',
  'canvas',
  'graph',
  'study',
  'vault',
  'finance',
  'toolkit',
  'calendar',
  'insights',
  'archived',
  'trash',
]);

const VIEW_LABELS: Record<NavView, string> = {
  hub: 'Command Hub',
  search: 'Keyword Search',
  today: 'Today',
  all: 'All Notes',
  html: 'HTML Files',
  files: 'Cloud Files',
  favorites: 'Favorites',
  folder: 'Notebook',
  tag: 'Tag',
  board: 'Task Board',
  canvas: 'Canvas Studio',
  graph: 'Knowledge Graph',
  study: 'Read & Study',
  vault: 'Vault & Snippets',
  finance: 'Money & Bills',
  toolkit: 'Work Toolkit',
  calendar: 'Calendar',
  insights: 'Insights',
  archived: 'Archive',
  trash: 'Trash',
};

export const NAV_HISTORY_MAX_KEY = 'daily-notes-nav-max-idx';

export function isOsFullView(view: NavView): boolean {
  return OS_FULL_VIEWS.has(view);
}

export function getViewLabel(view: NavView): string {
  return VIEW_LABELS[view] || 'Daily Notes';
}

export function normalizeNavEntry(entry: NavEntry): NavEntry {
  const view: NavView = VALID_VIEWS.has(entry.view) ? entry.view : 'hub';
  const folderId = view === 'folder' ? entry.folderId : null;
  const tagId = view === 'tag' ? entry.tagId : null;
  const noteId =
    isOsFullView(view) || entry.noteId === null || !Number.isInteger(entry.noteId)
      ? null
      : entry.noteId;

  if (view === 'folder' && folderId === null) {
    return { view: 'all', folderId: null, tagId: null, noteId };
  }
  if (view === 'tag' && tagId === null) {
    return { view: 'all', folderId: null, tagId: null, noteId };
  }

  return { view, folderId, tagId, noteId };
}

export function navEntryKey(entry: NavEntry): string {
  const norm = normalizeNavEntry(entry);
  return `${norm.view}|${norm.folderId ?? ''}|${norm.tagId ?? ''}|${norm.noteId ?? ''}`;
}

export function parseNavFromSearch(search: string): NavEntry | null {
  const params = new URLSearchParams(search);
  const rawView = params.get('view');
  const rawFolder = params.get('folder');
  const rawTag = params.get('tag');
  const rawNote = params.get('note');

  let noteId: number | null = null;
  if (rawNote !== null && /^\d+$/.test(rawNote)) {
    const parsed = parseInt(rawNote, 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      noteId = parsed;
    }
  }

  const hasValidView = Boolean(rawView && VALID_VIEWS.has(rawView as NavView));
  if (!hasValidView && noteId === null) {
    return null;
  }

  const view: NavView = hasValidView ? (rawView as NavView) : 'all';

  let folderId: number | 'unfiled' | null = null;
  if (view === 'folder') {
    if (rawFolder === 'unfiled') {
      folderId = 'unfiled';
    } else if (rawFolder && /^\d+$/.test(rawFolder)) {
      const parsed = parseInt(rawFolder, 10);
      if (Number.isInteger(parsed) && parsed > 0) {
        folderId = parsed;
      }
    }
  }

  let tagId: number | null = null;
  if (view === 'tag' && rawTag && /^\d+$/.test(rawTag)) {
    const parsed = parseInt(rawTag, 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      tagId = parsed;
    }
  }

  return normalizeNavEntry({ view, folderId, tagId, noteId });
}

export function buildNavUrl(
  entry: NavEntry,
  options?: { preserveShareInbox?: boolean }
): string {
  const norm = normalizeNavEntry(entry);
  const params = new URLSearchParams();

  if (norm.view !== 'hub') {
    params.set('view', norm.view);
  }
  if (norm.view === 'folder' && norm.folderId !== null) {
    params.set('folder', String(norm.folderId));
  }
  if (norm.view === 'tag' && norm.tagId !== null) {
    params.set('tag', String(norm.tagId));
  }
  // Only encode positive server IDs so offline temp IDs (< 0) never trigger 404 on reload
  if (norm.noteId !== null && norm.noteId > 0) {
    params.set('note', String(norm.noteId));
  }
  if (options?.preserveShareInbox) {
    params.set('share_inbox', '1');
  }

  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export interface HistoryNavState {
  __dnNav: true;
  idx: number;
  entry: NavEntry;
}

export function getNavHistoryState(state: unknown): {
  idx: number;
  entry: NavEntry | null;
} | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = (state as { __dnNav?: unknown; idx?: unknown; entry?: unknown });
  if (candidate.__dnNav !== true) return null;
  const idx =
    typeof candidate.idx === 'number' && Number.isInteger(candidate.idx) && candidate.idx >= 0
      ? candidate.idx
      : 0;

  let entry: NavEntry | null = null;
  if (candidate.entry && typeof candidate.entry === 'object') {
    const raw = candidate.entry as Partial<NavEntry>;
    if (typeof raw.view === 'string' && VALID_VIEWS.has(raw.view as NavView)) {
      const folderId =
        raw.folderId === 'unfiled' ||
        (typeof raw.folderId === 'number' && Number.isInteger(raw.folderId))
          ? raw.folderId
          : null;
      const tagId =
        typeof raw.tagId === 'number' && Number.isInteger(raw.tagId)
          ? raw.tagId
          : null;
      const noteId =
        typeof raw.noteId === 'number' && Number.isInteger(raw.noteId)
          ? raw.noteId
          : null;
      entry = normalizeNavEntry({
        view: raw.view as NavView,
        folderId,
        tagId,
        noteId,
      });
    }
  }

  return { idx, entry };
}

export function readStoredNavMaxIdx(): number {
  try {
    const raw = sessionStorage.getItem(NAV_HISTORY_MAX_KEY);
    if (!raw || !/^\d+$/.test(raw)) return 0;
    const parsed = parseInt(raw, 10);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeStoredNavMaxIdx(maxIdx: number): void {
  try {
    sessionStorage.setItem(NAV_HISTORY_MAX_KEY, String(Math.max(0, maxIdx)));
  } catch {
    // ignore storage quota errors
  }
}
