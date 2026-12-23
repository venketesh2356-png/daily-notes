import { useEffect, useMemo, useRef } from 'react';
import { useUIStore } from '../../store/uiStore';
import type { Folder, Note, SortOption, Tag } from '../../types';
import { formatRelativeTime, stripMarkdown } from '../../utils/templates';
import { isHtmlDocument } from '../../utils/htmlImport';
import { isEncryptedContent } from '../../utils/noteCrypto';
import { findPreviousUnfinishedTasks } from '../../utils/dailyRollover';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  ArchiveIcon,
  BellIcon,
  CheckSquareIcon,
  GlobeIcon,
  GridIcon,
  LayoutListIcon,
  LockIcon,
  PanelLeftIcon,
  PinIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from '../ui/Icons';

interface NoteListPaneProps {
  notes: Note[];
  allNotes?: Note[];
  folders: Folder[];
  tags: Tag[];
  loading: boolean;
  hasOlder: boolean;
  olderStatus: 'idle' | 'loading' | 'failed';
  onLoadOlder: () => void;
  onSelectNote: (id: number) => void;
  onCreateNote: () => void;
  onCreateTodayJournal?: () => void;
  onOpenImportHtml: () => void;
  onTogglePin: (note: Note) => void;
  onToggleFavorite: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
  onTrashNote: (note: Note) => void;
  onRestoreNote: (note: Note) => void;
  onDeletePermanently: (note: Note) => void;
  onEmptyTrash: () => void;
}

/** Sits at the end of the list and loads older notes when scrolled into view. */
function OlderNotes({
  status,
  onLoad,
}: {
  status: NoteListPaneProps['olderStatus'];
  onLoad: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || status !== 'idle') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoad();
      },
      { root: el.parentElement, rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [status, onLoad]);

  return (
    <div ref={ref} className="py-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
      {status === 'failed' ? (
        <>
          <p className="mb-2">Older notes could not be loaded.</p>
          <button
            type="button"
            onClick={onLoad}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Try again
          </button>
        </>
      ) : (
        'Loading older notes…'
      )}
    </div>
  );
}

export default function NoteListPane({
  notes,
  allNotes = [],
  folders,
  tags,
  loading,
  hasOlder,
  olderStatus,
  onLoadOlder,
  onSelectNote,
  onCreateNote,
  onCreateTodayJournal,
  onOpenImportHtml,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onTrashNote,
  onRestoreNote,
  onDeletePermanently,
  onEmptyTrash,
}: NoteListPaneProps) {
  const {
    activeView,
    activeFolderId,
    activeTagId,
    selectedNoteId,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    sidebarCollapsed,
    toggleSidebar,
    setMobileSidebarOpen,
    listLayout,
    toggleListLayout,
    filterHasTasks,
    filterHasReminders,
    filterPinnedOnly,
    filterHtmlOnly,
    toggleFilterHasTasks,
    toggleFilterHasReminders,
    toggleFilterPinnedOnly,
    toggleFilterHtmlOnly,
    clearFilters,
  } = useUIStore();

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (filterPinnedOnly && !n.isPinned) return false;
      if (filterHtmlOnly && !isHtmlDocument(n.content)) return false;
      if (filterHasReminders && !(n.reminders?.some((r) => !r.fired))) return false;
      if (filterHasTasks) {
        const hasChecklist = (n.checklistItems?.length ?? 0) > 0;
        const hasInlineTask = /^\s*[-*+]\s+\[[ xX]\]/m.test(n.content);
        if (!hasChecklist && !hasInlineTask) return false;
      }
      return true;
    });
  }, [
    notes,
    filterHasTasks,
    filterHasReminders,
    filterPinnedOnly,
    filterHtmlOnly,
  ]);

  const hasActiveFilters =
    filterHasTasks || filterHasReminders || filterPinnedOnly || filterHtmlOnly;

  const pendingRollover = useMemo(() => {
    if (activeView !== 'today' || allNotes.length === 0) {
      return { tasks: [], sourceDateKey: null, sourceDateLabel: '' };
    }
    return findPreviousUnfinishedTasks(allNotes, null);
  }, [activeView, allNotes]);

  const getHeaderTitle = (): string => {
    switch (activeView) {
      case 'today':
        return 'Today';
      case 'all':
        return 'All Notes';
      case 'html':
        return 'HTML Files';
      case 'favorites':
        return 'Favorites';
      case 'archived':
        return 'Archive';
      case 'trash':
        return 'Trash';
      case 'folder': {
        if (activeFolderId === 'unfiled') return 'Unfiled';
        const folder = folders.find((f) => f.id === activeFolderId);
        return folder ? `${folder.icon} ${folder.name}` : 'Notebook';
      }
      case 'tag': {
        const tag = tags.find((t) => t.id === activeTagId);
        return tag ? `#${tag.name}` : 'Tag';
      }
      default:
        return 'Notes';
    }
  };

  const pinnedNotes =
    activeView === 'trash' ? [] : filteredNotes.filter((n) => n.isPinned);
  const regularNotes =
    activeView === 'trash' ? filteredNotes : filteredNotes.filter((n) => !n.isPinned);

  const renderNoteCard = (note: Note) => {
    const isSelected = selectedNoteId === note.id;
    const snippet = stripMarkdown(note.content);
    const totalChecklist = note.checklistItems?.length ?? 0;
    const completedChecklist =
      note.checklistItems?.filter((c) => c.completed).length ?? 0;
    const activeReminders =
      note.reminders?.filter((r) => !r.fired).length ?? 0;

    return (
      <div
        key={note.id}
        onClick={() => onSelectNote(note.id)}
        className={`group relative px-3 py-2.5 rounded-xl cursor-pointer transition-all border ${
          isSelected
            ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-indigo-200 dark:border-indigo-800/70 shadow-xs'
            : 'bg-transparent border-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {note.icon && <span className="text-sm leading-none shrink-0">{note.icon}</span>}
            <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {note.title || 'Untitled Note'}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {note.isFavorite && (
              <StarIcon size={12} filled className="text-amber-500" />
            )}
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
              {formatRelativeTime(note.updatedAt)}
            </span>
          </div>
        </div>

        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
          {snippet || 'Empty note'}
        </p>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center flex-wrap gap-1 min-w-0">
            {isEncryptedContent(note.content) && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60">
                <LockIcon size={10} />
                <span>Locked</span>
              </span>
            )}
            {isHtmlDocument(note.content) && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60">
                <GlobeIcon size={10} />
                <span>HTML</span>
              </span>
            )}
            {note.folder && (
              <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 truncate max-w-[100px]">
                <span>{note.folder.icon}</span>
                <span className="truncate">{note.folder.name}</span>
              </span>
            )}
            {note.tags.slice(0, 2).map((nt) => (
              <span
                key={nt.tagId}
                className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: nt.tag.color }}
                />
                #{nt.tag.name}
              </span>
            ))}
            {note.tags.length > 2 && (
              <span className="text-[10px] text-zinc-400">+{note.tags.length - 2}</span>
            )}
            {totalChecklist > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                <CheckSquareIcon size={11} />
                {completedChecklist}/{totalChecklist}
              </span>
            )}
            {activeReminders > 0 && (
              <span className="inline-flex items-center text-[10px] text-indigo-500">
                <BellIcon size={11} />
              </span>
            )}
          </div>

          {/* Quick actions: on hover with a mouse, always on a touch screen */}
          <div
            className="hidden touch:flex shrink-0 touch:[&>button]:p-2 group-hover:flex items-center gap-0.5 bg-white/90 dark:bg-[#1a1d27]/95 rounded-md px-1 py-0.5 border border-zinc-200/80 dark:border-zinc-700/70 shadow-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {activeView === 'trash' ? (
              <>
                <button
                  type="button"
                  onClick={() => onRestoreNote(note)}
                  title="Restore note"
                  className="p-1 rounded text-zinc-500 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  <RotateCcwIcon size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePermanently(note)}
                  title="Delete permanently"
                  className="p-1 rounded text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <TrashIcon size={12} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onTogglePin(note)}
                  title={note.isPinned ? 'Unpin' : 'Pin'}
                  className={`p-1 rounded ${
                    note.isPinned
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                  }`}
                >
                  <PinIcon size={12} filled={note.isPinned} />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(note)}
                  title={note.isFavorite ? 'Remove favorite' : 'Favorite'}
                  className={`p-1 rounded ${
                    note.isFavorite
                      ? 'text-amber-500'
                      : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                  }`}
                >
                  <StarIcon size={12} filled={note.isFavorite} />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleArchive(note)}
                  title={note.isArchived ? 'Unarchive' : 'Archive'}
                  className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <ArchiveIcon size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => onTrashNote(note)}
                  title="Move to trash"
                  className="p-1 rounded text-zinc-400 hover:text-rose-600"
                >
                  <TrashIcon size={12} />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="w-full md:w-80 lg:w-84 h-full flex flex-col bg-white dark:bg-[#0f1117] border-r border-zinc-200/80 dark:border-zinc-800/80 shrink-0">
      {/* Header */}
      <div className="h-12 px-3 flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="md:hidden p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            title="Open navigation"
          >
            <PanelLeftIcon size={15} />
          </button>
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              title="Expand sidebar"
            >
              <PanelLeftIcon size={15} />
            </button>
          )}
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {getHeaderTitle()}
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums">({filteredNotes.length}
            {hasOlder && '+'})</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <ToolGuideButton
            guideId={activeView === 'html' ? 'html-files' : 'notes-editor'}
            compact
          />
          <button
            type="button"
            onClick={toggleListLayout}
            title={listLayout === 'list' ? 'Switch to Grid view' : 'Switch to List view'}
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {listLayout === 'list' ? <GridIcon size={14} /> : <LayoutListIcon size={14} />}
          </button>
          {activeView === 'trash' ? (
            notes.length > 0 && (
              <button
                type="button"
                onClick={onEmptyTrash}
                className="px-2 py-1 text-[11px] font-medium rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                Empty Trash
              </button>
            )
          ) : activeView === 'html' ? (
            <button
              type="button"
              onClick={onOpenImportHtml}
              title="Import HTML Files"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
            >
              <UploadIcon size={13} />
              <span>Import</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateNote}
              title="New Note"
              className="p-1.5 rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <PlusIcon size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Search & Sort Controls */}
      <div className="px-3 py-2 border-b border-zinc-200/60 dark:border-zinc-800/60 space-y-2 shrink-0">
        <div className="relative">
          <SearchIcon
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeView === 'html' ? 'Filter HTML files...' : 'Filter notes...'
            }
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-zinc-100/80 dark:bg-[#161922] border border-transparent focus:border-indigo-500/60 focus:bg-white dark:focus:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            >
              <XIcon size={12} />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>
            {activeView === 'trash'
              ? 'Auto-purged after 30 days'
              : 'Sorted by'}
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="bg-transparent text-zinc-700 dark:text-zinc-300 font-medium focus:outline-none cursor-pointer"
          >
            <option value="updated" className="dark:bg-[#161922]">
              Last updated
            </option>
            <option value="created" className="dark:bg-[#161922]">
              Date created
            </option>
            <option value="noteDate" className="dark:bg-[#161922]">
              Note date
            </option>
            <option value="title" className="dark:bg-[#161922]">
              Title (A–Z)
            </option>
          </select>
        </div>

        {activeView !== 'trash' && (
          <div className="flex items-center flex-wrap gap-1 pt-0.5">
            {activeView !== 'html' && (
              <button
                type="button"
                onClick={toggleFilterHasTasks}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                  filterHasTasks
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <CheckSquareIcon size={10} />
                <span>Tasks</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleFilterHasReminders}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                filterHasReminders
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <BellIcon size={10} />
              <span>Reminders</span>
            </button>
            <button
              type="button"
              onClick={toggleFilterPinnedOnly}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                filterPinnedOnly
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <PinIcon size={10} />
              <span>Pinned</span>
            </button>
            {(activeView === 'favorites' ||
              activeView === 'folder' ||
              activeView === 'tag' ||
              activeView === 'archived') && (
              <button
                type="button"
                onClick={toggleFilterHtmlOnly}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                  filterHtmlOnly
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <GlobeIcon size={10} />
                <span>HTML</span>
              </button>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-1.5 py-0.5 text-[10px] text-rose-500 hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* Note List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {loading ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-20 rounded-xl bg-zinc-100 dark:bg-zinc-800/50 animate-pulse"
              />
            ))}
          </div>
        ) : filteredNotes.length === 0 && !hasOlder ? (
          <div className="px-4 py-12 text-center">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">
              {searchQuery || hasActiveFilters
                ? 'No notes match your search or active filters.'
                : activeView === 'trash'
                ? 'Trash is empty.'
                : activeView === 'html'
                ? 'No HTML files saved yet.'
                : 'No notes in this view yet.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Clear filters
              </button>
            ) : (
              activeView !== 'trash' &&
              !searchQuery &&
              (activeView === 'html' ? (
                <button
                  type="button"
                  onClick={onOpenImportHtml}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors"
                >
                  <UploadIcon size={13} />
                  <span>Import HTML Files</span>
                </button>
              ) : activeView === 'today' ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onCreateTodayJournal ?? onCreateNote}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors"
                  >
                    <span>☀️</span>
                    <span>Start Today&rsquo;s Journal</span>
                  </button>
                  {pendingRollover.tasks.length > 0 && (
                    <p className="text-[11px] text-indigo-600 dark:text-indigo-400">
                      {pendingRollover.tasks.length} unfinished{' '}
                      {pendingRollover.tasks.length === 1 ? 'task' : 'tasks'} from{' '}
                      {pendingRollover.sourceDateLabel} ready to roll over
                    </p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onCreateNote}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors"
                >
                  <PlusIcon size={13} />
                  <span>Create Note</span>
                </button>
              ))
            )}
          </div>
        ) : (
          <>
            {pinnedNotes.length > 0 && (
              <div>
                <div className="px-2.5 py-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  <PinIcon size={10} />
                  <span>Pinned</span>
                </div>
                <div
                  className={
                    listLayout === 'grid'
                      ? 'grid grid-cols-2 gap-1.5'
                      : 'space-y-0.5'
                  }
                >
                  {pinnedNotes.map(renderNoteCard)}
                </div>
              </div>
            )}

            {regularNotes.length > 0 && (
              <div>
                {pinnedNotes.length > 0 && (
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    {activeView === 'html' ? 'HTML Files' : 'Notes'}
                  </div>
                )}
                <div
                  className={
                    listLayout === 'grid'
                      ? 'grid grid-cols-2 gap-1.5'
                      : 'space-y-0.5'
                  }
                >
                  {regularNotes.map(renderNoteCard)}
                </div>
              </div>
            )}
          </>
        )}
        {!loading && hasOlder && (
          <OlderNotes status={olderStatus} onLoad={onLoadOlder} />
        )}
      </div>
    </section>
  );
}
