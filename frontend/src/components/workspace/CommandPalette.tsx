import { useMemo, useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import { ambientAudio } from '../../utils/ambientAudio';
import type { Folder, Note, Tag } from '../../types';
import { getNoteTemplates } from '../../utils/templates';
import type { NoteTemplate } from '../../utils/templates';
import {
  extractSearchablePlainText,
  saveRecentKeyword,
} from '../../utils/keywordSearch';
import {
  ArchiveIcon,
  BarChartIcon,
  BookmarkIcon,
  BookOpenIcon,
  CalendarIcon,
  CloudIcon,
  CompassIcon,
  FileTextIcon,
  GlobeIcon,
  GraduationCapIcon,
  GridIcon,
  HeadphonesIcon,
  HomeIcon,
  KanbanIcon,
  LogOutIcon,
  MaximizeIcon,
  MoonIcon,
  NetworkIcon,
  PaletteIcon,
  PenToolIcon,
  PlusIcon,
  SaveIcon,
  SearchIcon,
  SparklesIcon,
  StarIcon,
  SunIcon,
  TrashIcon,
  UploadIcon,
  WalletIcon,
  WrenchIcon,
} from '../ui/Icons';

interface CommandItem {
  id: string;
  section: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteProps {
  notes: Note[];
  folders: Folder[];
  tags: Tag[];
  onCreateNote: (template?: NoteTemplate) => void;
  onOpenImportHtml: () => void;
  onOpenTemplateGallery?: () => void;
  onOpenAppearance?: () => void;
  onOpenSettings?: () => void;
  onStartTour?: () => void;
  onLogout: () => void;
  onOpenNote: (note: Note) => void;
}

function CommandPaletteDialog({
  notes,
  folders,
  tags,
  onCreateNote,
  onOpenImportHtml,
  onOpenTemplateGallery,
  onOpenAppearance,
  onOpenSettings,
  onStartTour,
  onLogout,
  onOpenNote,
  onClose,
}: CommandPaletteProps & { onClose: () => void }) {
  const {
    setView,
    theme,
    toggleTheme,
    zenMode,
    toggleZenMode,
    autoSaveEnabled,
    toggleAutoSave,
    listLayout,
    toggleListLayout,
    openToolGuide,
    setKeywordSearchQuery,
    setHighlightKeyword,
  } = useUIStore();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const templates = getNoteTemplates();
    const dailyTpl = templates.find((t) => t.id === 'daily-journal');

    const actions: CommandItem[] = [
      {
        id: 'act-new-note',
        section: 'Actions',
        label: 'Create New Note',
        hint: 'Blank page',
        icon: <PlusIcon size={14} />,
        onSelect: () => onCreateNote(),
      },
      {
        id: 'act-daily-journal',
        section: 'Actions',
        label: 'Create Daily Journal',
        hint: 'Template',
        icon: <SparklesIcon size={14} />,
        onSelect: () => onCreateNote(dailyTpl),
      },
      {
        id: 'act-import-html',
        section: 'Actions',
        label: 'Bulk Import HTML Files',
        hint: 'Save web pages',
        icon: <UploadIcon size={14} />,
        onSelect: () => onOpenImportHtml(),
      },
      ...(onOpenTemplateGallery
        ? [
            {
              id: 'act-template-gallery',
              section: 'Actions',
              label: `Browse Template Gallery (${templates.length} Templates)`,
              hint: 'Templates',
              icon: <SparklesIcon size={14} />,
              onSelect: () => onOpenTemplateGallery(),
            },
          ]
        : []),
      ...(onOpenSettings
        ? [
            {
              id: 'act-import-backup',
              section: 'Actions',
              label: 'Import Markdown / Restore JSON Backup',
              hint: 'Settings',
              icon: <UploadIcon size={14} />,
              onSelect: () => onOpenSettings(),
            },
          ]
        : []),
      {
        id: 'act-toggle-theme',
        section: 'Actions',
        label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`,
        hint: 'Appearance',
        icon: theme === 'dark' ? <SunIcon size={14} /> : <MoonIcon size={14} />,
        onSelect: () => toggleTheme(),
      },
      ...(onOpenAppearance
        ? [
            {
              id: 'act-appearance-studio',
              section: 'Actions',
              label: 'Open Theme & Typography Studio',
              hint: 'Appearance',
              icon: <PaletteIcon size={14} />,
              onSelect: () => onOpenAppearance(),
            },
          ]
        : []),
      ...(onStartTour
        ? [
            {
              id: 'act-feature-tour',
              section: 'Actions',
              label: 'Start Guided Feature Tour',
              hint: 'Help',
              icon: <CompassIcon size={14} />,
              onSelect: () => onStartTour(),
            },
          ]
        : []),
      {
        id: 'act-all-tools-guide',
        section: 'Actions',
        label: 'Browse All-Tools Guide & Examples (33 Guides)',
        hint: 'Help',
        icon: <BookOpenIcon size={14} />,
        onSelect: () => openToolGuide('catalog'),
      },
      {
        id: 'act-toggle-zen',
        section: 'Actions',
        label: zenMode ? 'Exit Focus / Zen Mode' : 'Enter Focus / Zen Mode',
        hint: '⌘⇧F',
        icon: <MaximizeIcon size={14} />,
        onSelect: () => toggleZenMode(),
      },
      {
        id: 'act-toggle-autosave',
        section: 'Actions',
        label: autoSaveEnabled ? 'Disable Auto-Save' : 'Enable Auto-Save',
        hint: 'Editor',
        icon: <SaveIcon size={14} />,
        onSelect: () => toggleAutoSave(),
      },
      {
        id: 'act-toggle-layout',
        section: 'Actions',
        label: `Switch Note List to ${listLayout === 'list' ? 'Grid' : 'List'} View`,
        hint: 'Layout',
        icon: <GridIcon size={14} />,
        onSelect: () => toggleListLayout(),
      },
      {
        id: 'act-toggle-audio',
        section: 'Actions',
        label: 'Toggle Focus Soundscape',
        hint: 'Ambient Audio',
        icon: <HeadphonesIcon size={14} />,
        onSelect: () => ambientAudio.toggle(),
      },
      {
        id: 'act-logout',
        section: 'Actions',
        label: 'Sign Out',
        hint: 'Account',
        icon: <LogOutIcon size={14} />,
        onSelect: () => onLogout(),
      },
      {
        id: 'nav-hub',
        section: 'Navigate',
        label: 'Go to Command Hub',
        icon: <HomeIcon size={14} />,
        onSelect: () => setView('hub'),
      },
      {
        id: 'nav-search',
        section: 'Navigate',
        label: 'Go to Keyword Search',
        hint: '⌘⇧K',
        icon: <SearchIcon size={14} />,
        onSelect: () => setView('search'),
      },
      {
        id: 'nav-today',
        section: 'Navigate',
        label: 'Go to Today',
        icon: <SparklesIcon size={14} />,
        onSelect: () => setView('today'),
      },
      {
        id: 'nav-all',
        section: 'Navigate',
        label: 'Go to All Notes',
        icon: <FileTextIcon size={14} />,
        onSelect: () => setView('all'),
      },
      {
        id: 'nav-html',
        section: 'Navigate',
        label: 'Go to HTML Files',
        icon: <GlobeIcon size={14} />,
        onSelect: () => setView('html'),
      },
      {
        id: 'nav-files',
        section: 'Navigate',
        label: 'Go to Cloud Files & PDFs',
        icon: <CloudIcon size={14} />,
        onSelect: () => setView('files'),
      },
      {
        id: 'nav-favorites',
        section: 'Navigate',
        label: 'Go to Favorites',
        icon: <StarIcon size={14} />,
        onSelect: () => setView('favorites'),
      },
      {
        id: 'nav-board',
        section: 'Navigate',
        label: 'Go to Task Board & Habits',
        icon: <KanbanIcon size={14} />,
        onSelect: () => setView('board'),
      },
      {
        id: 'nav-canvas',
        section: 'Navigate',
        label: 'Go to Canvas Studio',
        icon: <PenToolIcon size={14} />,
        onSelect: () => setView('canvas'),
      },
      {
        id: 'nav-graph',
        section: 'Navigate',
        label: 'Go to Knowledge Graph',
        icon: <NetworkIcon size={14} />,
        onSelect: () => setView('graph'),
      },
      {
        id: 'nav-study',
        section: 'Navigate',
        label: 'Go to Read-Later & Flashcards',
        icon: <GraduationCapIcon size={14} />,
        onSelect: () => setView('study'),
      },
      {
        id: 'nav-vault',
        section: 'Navigate',
        label: 'Go to Vault & Snippets',
        icon: <BookmarkIcon size={14} />,
        onSelect: () => setView('vault'),
      },
      {
        id: 'nav-finance',
        section: 'Navigate',
        label: 'Go to Money & Subscriptions',
        icon: <WalletIcon size={14} />,
        onSelect: () => setView('finance'),
      },
      {
        id: 'nav-toolkit',
        section: 'Navigate',
        label: 'Go to Work Toolkit',
        icon: <WrenchIcon size={14} />,
        onSelect: () => setView('toolkit'),
      },
      {
        id: 'nav-calendar',
        section: 'Navigate',
        label: 'Go to Calendar',
        icon: <CalendarIcon size={14} />,
        onSelect: () => setView('calendar'),
      },
      {
        id: 'nav-insights',
        section: 'Navigate',
        label: 'Go to Insights & Streak',
        icon: <BarChartIcon size={14} />,
        onSelect: () => setView('insights'),
      },
      {
        id: 'nav-archive',
        section: 'Navigate',
        label: 'Go to Archive',
        icon: <ArchiveIcon size={14} />,
        onSelect: () => setView('archived'),
      },
      {
        id: 'nav-trash',
        section: 'Navigate',
        label: 'Go to Trash',
        icon: <TrashIcon size={14} />,
        onSelect: () => setView('trash'),
      },
    ];

    const folderItems: CommandItem[] = folders.map((f) => ({
      id: `folder-${f.id}`,
      section: 'Notebooks',
      label: f.name,
      hint: `${f.noteCount ?? 0} notes`,
      icon: <span className="text-sm">{f.icon}</span>,
      onSelect: () => setView('folder', { folderId: f.id }),
    }));

    const tagItems: CommandItem[] = tags.map((t) => ({
      id: `tag-${t.id}`,
      section: 'Tags',
      label: `#${t.name}`,
      hint: `${t.noteCount ?? 0} notes`,
      icon: (
        <span
          className="w-2.5 h-2.5 rounded-full inline-block"
          style={{ backgroundColor: t.color }}
        />
      ),
      onSelect: () => setView('tag', { tagId: t.id }),
    }));

    const trimmedQuery = query.trim();
    const q = trimmedQuery.toLowerCase();

    const buildNoteItem = (n: Note, hintOverride?: string): CommandItem => ({
      id: `note-${n.id}`,
      section: 'Notes',
      label: `${n.icon ? `${n.icon} ` : ''}${n.title}`,
      hint: hintOverride || (n.folder ? n.folder.name : 'Unfiled'),
      icon: <FileTextIcon size={14} />,
      onSelect: () => {
        if (trimmedQuery) {
          saveRecentKeyword(trimmedQuery);
          setHighlightKeyword(trimmedQuery);
        }
        onOpenNote(n);
      },
    });

    if (!q) {
      const noteItems = notes.slice(0, 40).map((n) => buildNoteItem(n));
      return [...actions, ...noteItems, ...folderItems, ...tagItems].slice(0, 20);
    }

    const globalKeywordAction: CommandItem = {
      id: 'act-keyword-search-jump',
      section: 'Keyword Search',
      label: `Search "${trimmedQuery}" across all notes & journals`,
      hint: 'All mentions →',
      icon: <SearchIcon size={14} />,
      onSelect: () => {
        saveRecentKeyword(trimmedQuery);
        setKeywordSearchQuery(trimmedQuery);
        setView('search');
      },
    };

    const matchedNotes: CommandItem[] = [];
    for (const n of notes) {
      const titleHit = (n.title || '').toLowerCase().includes(q);
      const folderHit = (n.folder?.name || '').toLowerCase().includes(q);
      const tagHit = (n.tags || []).some((nt) =>
        (nt.tag?.name || '').toLowerCase().includes(q)
      );

      let bodyHit = false;
      let checklistHit = false;
      let snippetHint: string | undefined;

      if (!titleHit) {
        const { text: plain, isEncrypted } = extractSearchablePlainText(n.content || '');
        if (!isEncrypted && plain) {
          const lowerPlain = plain.toLowerCase();
          const idx = lowerPlain.indexOf(q);
          if (idx !== -1) {
            bodyHit = true;
            const start = Math.max(0, idx - 18);
            const end = Math.min(plain.length, idx + q.length + 28);
            const rawSnippet = plain.slice(start, end).replace(/\s+/g, ' ').trim();
            snippetHint = `${start > 0 ? '…' : ''}${rawSnippet}${end < plain.length ? '…' : ''}`;
          }
        }
        if (!bodyHit && !isEncrypted && Array.isArray(n.checklistItems)) {
          const foundTask = n.checklistItems.find((ci) =>
            (ci.text || '').toLowerCase().includes(q)
          );
          if (foundTask) {
            checklistHit = true;
            snippetHint = `☑ ${foundTask.text.slice(0, 42)}`;
          }
        }
      }

      if (titleHit || folderHit || tagHit || bodyHit || checklistHit) {
        matchedNotes.push(
          buildNoteItem(
            n,
            snippetHint || (tagHit && !titleHit ? 'Matched tag' : undefined)
          )
        );
      }
      if (matchedNotes.length >= 16) break;
    }

    const otherMatches = [...actions, ...folderItems, ...tagItems].filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q))
    );

    return [globalKeywordAction, ...matchedNotes, ...otherMatches].slice(0, 24);
  }, [
    notes,
    folders,
    tags,
    query,
    theme,
    zenMode,
    autoSaveEnabled,
    listLayout,
    onCreateNote,
    onOpenImportHtml,
    onOpenTemplateGallery,
    onOpenAppearance,
    onOpenSettings,
    onStartTour,
    onLogout,
    onOpenNote,
    setView,
    toggleTheme,
    toggleZenMode,
    toggleAutoSave,
    toggleListLayout,
    openToolGuide,
    setKeywordSearchQuery,
    setHighlightKeyword,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        items.length ? (prev - 1 + items.length) % items.length : 0
      );
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/40 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800">
          <SearchIcon size={16} className="text-zinc-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search notes, notebooks, tags, or commands..."
            autoFocus
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              No matching commands or notes.
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                      : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="text-zinc-400 shrink-0">{item.icon}</span>
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="text-[11px] text-zinc-400 shrink-0">
                    {item.hint || item.section}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default function CommandPalette(props: CommandPaletteProps) {
  const { commandPaletteOpen, setCommandPaletteOpen } = useUIStore();
  if (!commandPaletteOpen) return null;
  return (
    <CommandPaletteDialog
      {...props}
      onClose={() => setCommandPaletteOpen(false)}
    />
  );
}
