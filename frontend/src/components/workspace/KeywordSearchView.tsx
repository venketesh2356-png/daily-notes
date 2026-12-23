import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ALL_NOTES } from '../../utils/paging';
import { notesApi } from '../../api/notes';
import { useUIStore } from '../../store/uiStore';
import type { Folder, Note, Tag } from '../../types';
import {
  clearRecentKeywords,
  findKeywordMatchesInNotes,
  loadRecentKeywords,
  saveRecentKeyword,
  splitHighlightSegments,
  type KeywordSearchOptions,
} from '../../utils/keywordSearch';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  ArchiveIcon,
  CalendarIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ClockIcon,
  ColumnsIcon,
  FileTextIcon,
  FolderIcon,
  GlobeIcon,
  LockIcon,
  SearchIcon,
  SparklesIcon,
  TagIcon,
  TrashIcon,
  XIcon,
} from '../ui/Icons';
import MobileMenuButton from '../ui/MobileMenuButton';

type SearchScope = 'all' | 'notes' | 'html';
type SearchSort = 'matches' | 'updated' | 'date';

const INITIAL_EXCERPTS_SHOWN = 4;

interface HighlightTextProps {
  text: string;
  query: string;
  opts: KeywordSearchOptions;
  className?: string;
}

function HighlightText({ text, query, opts, className = '' }: HighlightTextProps) {
  const segments = splitHighlightSegments(text, query, opts);
  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="px-0.5 rounded bg-amber-200/90 dark:bg-amber-500/35 text-zinc-900 dark:text-amber-100 font-medium"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </span>
  );
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB');
}

function pickRicherNote(a: Note, b: Note): Note {
  const aTime = new Date(a.updatedAt).getTime() || 0;
  const bTime = new Date(b.updatedAt).getTime() || 0;
  if (bTime > aTime) return b;
  if (aTime > bTime) return a;
  return (b.content?.length ?? 0) > (a.content?.length ?? 0) ? b : a;
}

interface KeywordSearchViewProps {
  notes: Note[];
  folders: Folder[];
  tags: Tag[];
  onOpenNote: (note: Note, keyword: string) => void;
  onOpenSplitNote: (note: Note) => void;
}

export default function KeywordSearchView({
  notes,
  folders,
  tags,
  onOpenNote,
  onOpenSplitNote,
}: KeywordSearchViewProps) {
  const { keywordSearchQuery, setKeywordSearchQuery } = useUIStore();

  const [debouncedQuery, setDebouncedQuery] = useState(
    keywordSearchQuery.trim()
  );
  const [scope, setScope] = useState<SearchScope>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SearchSort>('matches');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});
  const [recentKeywords, setRecentKeywords] = useState<string[]>(() =>
    loadRecentKeywords()
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(keywordSearchQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [keywordSearchQuery]);

  const trimmedQuery = keywordSearchQuery.trim();
  const hasServerQuery = debouncedQuery.length >= 2;

  const { data: serverActiveNotes = [], isFetching: fetchingActive } = useQuery({
    queryKey: ['notes', 'keyword-search', 'active', debouncedQuery],
    queryFn: () =>
      notesApi.getNotes({
        view: 'all',
        includeHtml: true,
        search: debouncedQuery,
        limit: ALL_NOTES,
      }),
    enabled: hasServerQuery,
    staleTime: 30_000,
  });

  const { data: serverArchivedNotes = [], isFetching: fetchingArchived } =
    useQuery({
      queryKey: ['notes', 'keyword-search', 'archived', debouncedQuery],
      queryFn: () =>
        notesApi.getNotes({
          view: 'archived',
          includeHtml: true,
          search: debouncedQuery,
          limit: ALL_NOTES,
        }),
      enabled: hasServerQuery && includeArchived,
      staleTime: 30_000,
    });

  const isSearchingServer = fetchingActive || fetchingArchived;

  const mergedNotes = useMemo<Note[]>(() => {
    const map = new Map<number, Note>();

    const upsert = (note: Note) => {
      if (!includeArchived && note.isArchived) return;
      if (note.isTrashed) return;
      const existing = map.get(note.id);
      if (!existing) {
        map.set(note.id, note);
      } else {
        map.set(note.id, pickRicherNote(existing, note));
      }
    };

    notes.forEach(upsert);
    if (hasServerQuery) {
      serverActiveNotes.forEach(upsert);
      if (includeArchived) {
        serverArchivedNotes.forEach(upsert);
      }
    }

    return Array.from(map.values());
  }, [notes, serverActiveNotes, serverArchivedNotes, hasServerQuery, includeArchived]);

  const searchOpts = useMemo<KeywordSearchOptions>(
    () => ({ caseSensitive, wholeWord }),
    [caseSensitive, wholeWord]
  );

  const rawMatches = useMemo(() => {
    if (!trimmedQuery) return [];
    return findKeywordMatchesInNotes(mergedNotes, trimmedQuery, searchOpts);
  }, [mergedNotes, trimmedQuery, searchOpts]);

  const filteredMatches = useMemo(() => {
    const filtered = rawMatches.filter((m) => {
      if (scope === 'notes' && m.isHtml) return false;
      if (scope === 'html' && !m.isHtml) return false;

      if (folderFilter === 'unfiled' && m.note.folderId !== null) return false;
      if (
        folderFilter !== 'all' &&
        folderFilter !== 'unfiled' &&
        String(m.note.folderId) !== folderFilter
      ) {
        return false;
      }

      if (tagFilter !== 'all') {
        const hasTag = m.note.tags?.some((nt) => String(nt.tagId) === tagFilter);
        if (!hasTag) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'matches') {
        if (b.totalMatches !== a.totalMatches) return b.totalMatches - a.totalMatches;
        if (b.titleMatches !== a.titleMatches) return b.titleMatches - a.titleMatches;
      } else if (sortBy === 'date') {
        const diff =
          new Date(b.note.noteDate).getTime() - new Date(a.note.noteDate).getTime();
        if (diff !== 0) return diff;
      }
      return (
        new Date(b.note.updatedAt).getTime() - new Date(a.note.updatedAt).getTime()
      );
    });

    return filtered;
  }, [rawMatches, scope, folderFilter, tagFilter, sortBy]);

  const stats = useMemo(() => {
    let totalMentions = 0;
    let htmlCount = 0;
    let archivedCount = 0;
    let lockedCount = 0;
    for (const m of filteredMatches) {
      totalMentions += m.totalMatches;
      if (m.isHtml) htmlCount++;
      if (m.note.isArchived) archivedCount++;
      if (m.isEncrypted) lockedCount++;
    }
    return {
      notesCount: filteredMatches.length,
      totalMentions,
      htmlCount,
      archivedCount,
      lockedCount,
    };
  }, [filteredMatches]);

  const hasActiveFilters =
    scope !== 'all' || folderFilter !== 'all' || tagFilter !== 'all';

  const commitRecent = (kw: string) => {
    const cleaned = kw.trim();
    if (cleaned.length >= 2) {
      setRecentKeywords(saveRecentKeyword(cleaned));
    }
  };

  const handleOpenMatch = (note: Note) => {
    commitRecent(trimmedQuery);
    onOpenNote(note, trimmedQuery);
  };

  const handleQuickKeyword = (kw: string) => {
    setKeywordSearchQuery(kw);
    commitRecent(kw);
  };

  const handleClearFilters = () => {
    setScope('all');
    setFolderFilter('all');
    setTagFilter('all');
  };

  const toggleExpandCard = (noteId: number) => {
    setExpandedCards((prev) => ({ ...prev, [noteId]: !prev[noteId] }));
  };

  const suggestionChips = useMemo(() => {
    const list: string[] = [];
    for (const t of tags.slice(0, 6)) {
      if (t.name && !list.includes(t.name)) list.push(t.name);
    }
    for (const f of folders.slice(0, 4)) {
      if (f.name && !list.includes(f.name)) list.push(f.name);
    }
    return list;
  }, [tags, folders]);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#f7f8fa] dark:bg-[#0f1117]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <MobileMenuButton />
            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <SearchIcon size={20} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                Keyword Search
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Find every note, journal, HTML file, or checklist where a keyword is mentioned
              </p>
            </div>
          </div>

          <ToolGuideButton guideId="keyword-search" />
        </div>

        {/* Search Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitRecent(trimmedQuery);
          }}
          className="relative"
        >
          <SearchIcon
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
          />
          <input
            type="text"
            value={keywordSearchQuery}
            onChange={(e) => setKeywordSearchQuery(e.target.value)}
            placeholder="Type any keyword or phrase (e.g. budget, meeting, recipe, project)..."
            autoFocus
            className="w-full pl-11 pr-24 py-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/60 focus:border-indigo-500"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {isSearchingServer && (
              <span
                title="Searching cloud notes..."
                className="w-4 h-4 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin"
              />
            )}
            {keywordSearchQuery && (
              <button
                type="button"
                onClick={() => setKeywordSearchQuery('')}
                title="Clear search"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <XIcon size={15} />
              </button>
            )}
          </div>
        </form>

        {/* Filters & Options Bar */}
        <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-3 flex flex-wrap items-center gap-2.5">
          {/* Scope pills */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/80">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'notes', label: 'Notes & Journals' },
                { id: 'html', label: 'HTML Files' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setScope(item.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  scope === item.id
                    ? 'bg-white dark:bg-[#161922] text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            aria-label="Filter by notebook"
            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-[11px] text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">All Notebooks</option>
            <option value="unfiled">Unfiled</option>
            {folders.map((f) => (
              <option key={f.id} value={String(f.id)}>
                {f.icon} {f.name}
              </option>
            ))}
          </select>

          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            aria-label="Filter by tag"
            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-[11px] text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">All Tags</option>
            {tags.map((t) => (
              <option key={t.id} value={String(t.id)}>
                #{t.name}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SearchSort)}
            aria-label="Sort results"
            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-[11px] text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="matches">Sort: Most Matches</option>
            <option value="updated">Sort: Recently Updated</option>
            <option value="date">Sort: Newest Date</option>
          </select>

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => setCaseSensitive((v) => !v)}
              title="Match exact uppercase/lowercase"
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                caseSensitive
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              Aa Case Sensitive
            </button>
            <button
              type="button"
              onClick={() => setWholeWord((v) => !v)}
              title="Match complete words only"
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                wholeWord
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              Whole Word
            </button>
            <button
              type="button"
              onClick={() => setIncludeArchived((v) => !v)}
              title="Also search inside archived notes"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                includeArchived
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <ArchiveIcon size={12} />
              <span>Include Archived</span>
            </button>
          </div>
        </div>

        {/* Empty Query State */}
        {!trimmedQuery ? (
          <div className="space-y-4">
            {recentKeywords.length > 0 && (
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    <ClockIcon size={14} className="text-zinc-400" />
                    <span>Recent Searches</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentKeywords();
                      setRecentKeywords([]);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-rose-500 transition-colors"
                  >
                    <TrashIcon size={11} />
                    <span>Clear history</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentKeywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => handleQuickKeyword(kw)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-xs text-zinc-700 dark:text-zinc-200 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                    >
                      <SearchIcon size={11} className="opacity-60" />
                      <span>{kw}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {suggestionChips.length > 0 && (
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  <SparklesIcon size={14} className="text-indigo-500" />
                  <span>Quick Suggestions from Your Tags & Notebooks</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestionChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleQuickKeyword(chip)}
                      className="px-3 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 text-xs text-zinc-700 dark:text-zinc-200 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-5 space-y-2.5">
              <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                How Keyword Search works
              </div>
              <ul className="text-xs text-zinc-500 dark:text-zinc-400 space-y-1.5 list-disc pl-4">
                <li>
                  Scans note titles, full journal bodies, HTML documents, checklists, tags, and notebook names together.
                </li>
                <li>
                  Displays every matching line with highlighted context so you can spot where a keyword appears before opening the note.
                </li>
                <li>
                  Press <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px]">⌘⇧K</kbd> anytime to open Keyword Search from anywhere in your workspace.
                </li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-zinc-600 dark:text-zinc-300">
                <span>
                  Found{' '}
                  <strong className="text-zinc-900 dark:text-zinc-50">
                    {stats.totalMentions}
                  </strong>{' '}
                  {stats.totalMentions === 1 ? 'mention' : 'mentions'} across{' '}
                  <strong className="text-zinc-900 dark:text-zinc-50">
                    {stats.notesCount}
                  </strong>{' '}
                  {stats.notesCount === 1 ? 'note' : 'notes'}
                </span>
                {stats.htmlCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[10px] font-medium">
                    {stats.htmlCount} HTML
                  </span>
                )}
                {stats.archivedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
                    {stats.archivedCount} Archived
                  </span>
                )}
                {stats.lockedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[10px] font-medium">
                    {stats.lockedCount} Locked (title/tags only)
                  </span>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Reset filters
                </button>
              )}
            </div>

            {/* Results */}
            {filteredMatches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white/70 dark:bg-[#161922]/60 py-14 px-6 text-center space-y-2">
                <SearchIcon size={24} className="mx-auto text-zinc-300 dark:text-zinc-600" />
                <div className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                  No mentions found for &ldquo;{trimmedQuery}&rdquo;
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  {hasActiveFilters
                    ? 'Try resetting your Scope, Notebook, or Tag filters.'
                    : includeArchived
                      ? 'Try a shorter keyword or turn off Case Sensitive / Whole Word.'
                      : 'Try enabling "Include Archived", using a shorter keyword, or turning off Whole Word.'}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredMatches.map((match) => {
                  const isExpanded = Boolean(expandedCards[match.note.id]);
                  const visibleExcerpts = isExpanded
                    ? match.excerpts
                    : match.excerpts.slice(0, INITIAL_EXCERPTS_SHOWN);
                  const hiddenCount = match.excerpts.length - visibleExcerpts.length;

                  return (
                    <div
                      key={match.note.id}
                      className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-3 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-800/80 transition-colors"
                    >
                      {/* Card Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-base shrink-0 leading-none">
                              {match.note.icon || (match.isHtml ? '🌐' : '📝')}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenMatch(match.note)}
                              className="text-left text-sm font-semibold text-zinc-900 dark:text-zinc-50 hover:text-indigo-600 dark:hover:text-indigo-400 truncate transition-colors"
                            >
                              <HighlightText
                                text={match.note.title || 'Untitled'}
                                query={trimmedQuery}
                                opts={searchOpts}
                              />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                              {match.totalMatches}{' '}
                              {match.totalMatches === 1 ? 'match' : 'matches'}
                            </span>

                            {match.isHtml && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-medium">
                                <GlobeIcon size={10} />
                                HTML
                              </span>
                            )}

                            {match.note.isArchived && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-medium">
                                <ArchiveIcon size={10} />
                                Archived
                              </span>
                            )}

                            {match.isEncrypted && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium">
                                <LockIcon size={10} />
                                Locked (body encrypted)
                              </span>
                            )}

                            <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 px-1.5">
                              <FolderIcon size={11} />
                              {match.folderMatched ? (
                                <HighlightText
                                  text={match.note.folder?.name || 'Unfiled'}
                                  query={trimmedQuery}
                                  opts={searchOpts}
                                />
                              ) : (
                                <span>{match.note.folder?.name || 'Unfiled'}</span>
                              )}
                            </span>

                            {match.note.noteDate && (
                              <span className="inline-flex items-center gap-1 text-zinc-400 dark:text-zinc-500 px-1">
                                <CalendarIcon size={11} />
                                {formatShortDate(match.note.noteDate)}
                              </span>
                            )}

                            {match.note.tags?.map((nt) => {
                              const tagName = nt.tag?.name || '';
                              const isTagMatch = match.matchedTags.includes(tagName);
                              return (
                                <span
                                  key={nt.tagId}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] ${
                                    isTagMatch
                                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60 font-medium'
                                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                                  }`}
                                >
                                  <TagIcon size={9} />
                                  <HighlightText
                                    text={`#${tagName}`}
                                    query={trimmedQuery}
                                    opts={searchOpts}
                                  />
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenMatch(match.note)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium transition-colors"
                          >
                            <FileTextIcon size={12} />
                            <span>Open Note</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              commitRecent(trimmedQuery);
                              onOpenSplitNote(match.note);
                            }}
                            title="Open in Split Reference View"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-medium transition-colors"
                          >
                            <ColumnsIcon size={12} />
                            <span className="hidden sm:inline">Split</span>
                          </button>
                        </div>
                      </div>

                      {/* Matching Excerpts */}
                      {visibleExcerpts.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                          {visibleExcerpts.map((ex) => (
                            <button
                              key={ex.id}
                              type="button"
                              onClick={() => handleOpenMatch(match.note)}
                              className="w-full text-left flex items-start gap-2.5 px-2.5 py-1.5 rounded-lg bg-zinc-50/90 dark:bg-[#0f1117]/80 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 transition-colors group"
                            >
                              <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 shrink-0 pt-0.5 tabular-nums w-12">
                                Line {ex.lineNumber}
                              </span>
                              <span className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed min-w-0 flex-1 break-words">
                                <HighlightText
                                  text={ex.text}
                                  query={trimmedQuery}
                                  opts={searchOpts}
                                />
                              </span>
                            </button>
                          ))}

                          {match.excerpts.length > INITIAL_EXCERPTS_SHOWN && (
                            <button
                              type="button"
                              onClick={() => toggleExpandCard(match.note.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <ChevronDownIcon
                                size={12}
                                className={`transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                              <span>
                                {isExpanded
                                  ? 'Show fewer mentions'
                                  : `Show all ${match.excerpts.length} matching lines (+${hiddenCount} more)`}
                              </span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Matching Checklist Items */}
                      {match.checklistMatches.length > 0 && (
                        <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 space-y-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            <CheckSquareIcon size={11} />
                            <span>Checklist Mentions</span>
                          </div>
                          <div className="space-y-1">
                            {match.checklistMatches.map((ci, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleOpenMatch(match.note)}
                                className="w-full text-left flex items-center gap-2 px-2.5 py-1 rounded-lg bg-zinc-50/70 dark:bg-[#0f1117]/60 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 text-xs"
                              >
                                <span
                                  className={`text-[10px] ${
                                    ci.completed ? 'text-emerald-500' : 'text-zinc-400'
                                  }`}
                                >
                                  {ci.completed ? '☑' : '☐'}
                                </span>
                                <span
                                  className={
                                    ci.completed
                                      ? 'line-through text-zinc-400'
                                      : 'text-zinc-700 dark:text-zinc-300'
                                  }
                                >
                                  <HighlightText
                                    text={ci.text}
                                    query={trimmedQuery}
                                    opts={searchOpts}
                                  />
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
