import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import { useVoiceDictation } from '../../hooks/useVoiceDictation';
import { uploadsApi } from '../../api/uploads';
import type { ChecklistItem, Folder, Note, Tag } from '../../types';
import {
  exportNoteAsMarkdown,
  getNoteTemplates,
  getWordStats,
  toLocalDateInputValue,
} from '../../utils/templates';
import type { NoteTemplate } from '../../utils/templates';
import {
  extractRawHtml,
  isChunkedContent,
  isHtmlDocument,
  wrapHtmlDocument,
} from '../../utils/htmlImport';
import {
  decryptLockedNote,
  getEncryptedHint,
  isEncryptedContent,
} from '../../utils/noteCrypto';
import { plainChecklist, sameJson } from '../../utils/merge';
import {
  LockedElsewhereError,
  noteSaver,
  OTHER_DEVICE_MESSAGE,
  rawBase,
  readNote,
  type NoteEdit,
  type NoteLock,
  type NoteVersionBase,
  type SaveOutcome,
  type SendNote,
} from '../../utils/noteSaver';
import { exportNoteToPdf } from '../../utils/pdfExport';
import { countKeywordOccurrences } from '../../utils/keywordSearch';
import {
  dismissRolloverToday,
  findPreviousUnfinishedTasks,
  isNoteFromToday,
  isRolloverDismissedToday,
  mergeRolloverTasksIntoNote,
  toLocalDateKey,
} from '../../utils/dailyRollover';
import MarkdownPreview from './MarkdownPreview';
import ChecklistPanel from './ChecklistPanel';
import BacklinksPanel from './BacklinksPanel';
import HtmlDocumentViewer from './HtmlDocumentViewer';
import VisualBlockEditor from './VisualBlockEditor';
import SlashCommandMenu from './SlashCommandMenu';
import {
  filterSlashCommands,
  type SlashCommandItem,
} from './slashCommands';
import PomodoroWidget from '../workspace/PomodoroWidget';
import LockNoteModal from '../workspace/LockNoteModal';
import ShareNoteModal from '../workspace/ShareNoteModal';
import ReminderAlertsSwitch from '../ui/ReminderAlertsSwitch';
import ToggleSwitch from '../ui/ToggleSwitch';
import ToolbarPopover from '../ui/ToolbarPopover';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  VoiceDictationControl,
  VoiceInterimBanner,
} from '../ui/VoiceDictationControl';
import {
  ArchiveIcon,
  BellIcon,
  BoldIcon,
  CalendarIcon,
  CheckIcon,
  CheckSquareIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CodeIcon,
  ColumnsIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FolderIcon,
  GraduationCapIcon,
  HeadingIcon,
  HistoryIcon,
  ImageIcon,
  InfoIcon,
  ItalicIcon,
  Link2Icon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  LockIcon,
  MaximizeIcon,
  MinimizeIcon,
  MinusIcon,
  PaletteIcon,
  PinIcon,
  PlusIcon,
  PrinterIcon,
  QuoteIcon,
  RotateCcwIcon,
  SaveIcon,
  SearchIcon,
  ShareIcon,
  SmileIcon,
  SparklesIcon,
  StarIcon,
  StrikethroughIcon,
  TableIcon,
  TagIcon,
  TrashIcon,
  TypeIcon,
  UploadIcon,
  XIcon,
} from '../ui/Icons';

const NoteFlashcardsModal = lazy(
  () => import('../workspace/NoteFlashcardsModal')
);
const NoteHistoryModal = lazy(() => import('./NoteHistoryModal'));

const PAGE_ICONS = ['📝', '☀️', '🚀', '💡', '📚', '✅', '🎯', '🔥', '🧠', '💼', '🌿', '⚡'];

const COVER_OPTIONS = [
  { id: null as string | null, label: 'None', className: 'bg-zinc-200 dark:bg-zinc-700' },
  {
    id: 'indigo',
    label: 'Indigo',
    className: 'bg-gradient-to-r from-indigo-500/80 via-violet-500/75 to-purple-500/80',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    className: 'bg-gradient-to-r from-emerald-500/80 via-teal-500/75 to-cyan-500/80',
  },
  {
    id: 'amber',
    label: 'Sunset',
    className: 'bg-gradient-to-r from-amber-500/80 via-orange-500/75 to-rose-500/80',
  },
  {
    id: 'slate',
    label: 'Slate',
    className: 'bg-gradient-to-r from-slate-600/80 via-zinc-600/75 to-stone-600/80',
  },
];

function getCoverClass(coverColor: string | null): string | null {
  const found = COVER_OPTIONS.find((c) => c.id === coverColor && c.id !== null);
  return found ? found.className : null;
}

interface NoteEditorPaneProps {
  note: Note | null;
  userId?: number;
  loadingFullNote?: boolean;
  allNotes: Note[];
  folders: Folder[];
  tags: Tag[];
  onUpdateNote: SendNote;
  onNoteSynced?: (updated: Note) => void;
  onDuplicateNote: (id: number) => Promise<void>;
  onTrashNote: (note: Note) => Promise<void>;
  onRestoreNote: (note: Note) => Promise<void>;
  onDeletePermanently: (note: Note) => Promise<void>;
  onCreateTag: (name: string, color?: string) => Promise<Tag>;
  onCreateReminder: (noteId: number, remindAt: string, message: string) => Promise<void>;
  onDeleteReminder: (id: number) => Promise<void>;
  onCreateNote: (template?: NoteTemplate) => void;
  onOpenOrCreateWikiLink: (title: string) => void;
  onConvertHtmlToNote: (
    title: string,
    markdown: string,
    folderId: number | null
  ) => Promise<void>;
  onBackMobile?: () => void;
  splitOpen?: boolean;
  onToggleSplit?: () => void;
  onOpenAppearance?: () => void;
}

export default function NoteEditorPane({
  note,
  userId,
  loadingFullNote = false,
  allNotes,
  folders,
  tags,
  onUpdateNote,
  onNoteSynced,
  onDuplicateNote,
  onTrashNote,
  onRestoreNote,
  onDeletePermanently,
  onCreateTag,
  onCreateReminder,
  onDeleteReminder,
  onCreateNote,
  onOpenOrCreateWikiLink,
  onConvertHtmlToNote,
  onBackMobile,
  splitOpen = false,
  onToggleSplit,
  onOpenAppearance,
}: NoteEditorPaneProps) {
  const {
    editorMode,
    setEditorMode,
    editorFont,
    setEditorFont,
    editorFontSize,
    setEditorFontSize,
    editorLineHeight,
    setEditorLineHeight,
    editorWidth,
    setEditorWidth,
    accentColor,
    autoSaveEnabled,
    toggleAutoSave,
    spellCheckEnabled,
    toggleSpellCheck,
    zenMode,
    toggleZenMode,
    highlightKeyword,
    setHighlightKeyword,
    setView,
  } = useUIStore();

  const [syncedNoteId, setSyncedNoteId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [saveState, setSaveState] = useState<
    'saved' | 'saving' | 'dirty' | 'error'
  >('saved');

  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [showTagPopover, setShowTagPopover] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [showReminderPopover, setShowReminderPopover] = useState(false);
  const [reminderAt, setReminderAt] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [showImagePopover, setShowImagePopover] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageAltInput, setImageAltInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showTypographyPopover, setShowTypographyPopover] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [flashcardsModalOpen, setFlashcardsModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [showRolloverPreview, setShowRolloverPreview] = useState(false);
  const [rolloverDeselectedIds, setRolloverDeselectedIds] = useState<Set<string>>(
    () => new Set()
  );
  const [dismissedRolloverKey, setDismissedRolloverKey] = useState<string | null>(
    null
  );
  const [sessionLock, setSessionLock] = useState<{
    noteId: number;
    passphrase: string;
    hint: string;
  } | null>(null);
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [visualSyncTick, setVisualSyncTick] = useState(0);
  const [slashMatch, setSlashMatch] = useState<{
    start: number;
    end: number;
    query: string;
  } | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestNoteIdRef = useRef<number | null>(null);
  const contentRef = useRef('');
  const checklistRef = useRef<ChecklistItem[]>([]);
  const editorModeRef = useRef(editorMode);
  const sessionLockRef = useRef<{
    noteId: number;
    passphrase: string;
    hint: string;
  } | null>(null);

  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  useEffect(() => {
    checklistRef.current = checklistItems;
  }, [checklistItems]);

  useEffect(() => {
    editorModeRef.current = editorMode;
  }, [editorMode]);

  useEffect(() => {
    sessionLockRef.current = sessionLock;
  }, [sessionLock]);
  const loadedContentChunkedRef = useRef<boolean>(false);

  const showVersion = useCallback((version: NoteVersionBase) => {
    const text = version.content ?? '';
    const items = version.checklistItems ?? [];
    setTitle(version.title);
    contentRef.current = text;
    setContent(text);
    checklistRef.current = items;
    setChecklistItems(items);
    setVisualSyncTick((t) => t + 1);
  }, []);

  /** Send this note's unsaved text. Throws if it was not saved; the text is kept. */
  const persist = useCallback(
    async (id: number, previousLock: NoteLock | null = null) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (!noteSaver.hasDraft(id)) return null;
      const isOpen = () => latestNoteIdRef.current === id;
      if (isOpen()) setSaveState('saving');
      try {
        const outcome = await noteSaver.save(id, onUpdateNote, previousLock);
        if (outcome?.overlap) {
          toast(OTHER_DEVICE_MESSAGE, { duration: 8000 });
        } else if (outcome?.merged) {
          toast('Added changes from your other device');
        }
        if (isOpen()) {
          if (outcome?.merged && outcome.base) {
            showVersion({ ...outcome.base, ...noteSaver.getUnsaved(id)?.edit });
          }
          setSaveState(noteSaver.isBusy(id) ? 'dirty' : 'saved');
        }
        return outcome;
      } catch (err) {
        if (isOpen()) setSaveState('error');
        if (err instanceof LockedElsewhereError) {
          toast.error(err.message, { id: 'note-save-failed', duration: 8000 });
        }
        throw err;
      }
    },
    [onUpdateNote, showVersion]
  );

  const flushPendingSave = useCallback(
    async (id = latestNoteIdRef.current) => {
      if (id === null) return;
      await persist(id).catch(() => undefined); // already shown to the user
    },
    [persist]
  );

  const flushPendingSaveRef = useRef(flushPendingSave);

  useEffect(() => {
    flushPendingSaveRef.current = flushPendingSave;
  }, [flushPendingSave]);

  // Sync local editor state when switching notes or when full chunked content loads
  useEffect(() => {
    if (latestNoteIdRef.current !== (note?.id ?? null)) {
      void flushPendingSave(latestNoteIdRef.current);
      latestNoteIdRef.current = note?.id ?? null;
      loadedContentChunkedRef.current = note ? isChunkedContent(note.content) : false;
      // Text typed here that is not saved yet wins over the saved copy.
      const unsaved = note ? noteSaver.getUnsaved(note.id) : null;
      if (note && !(unsaved && noteSaver.getBase(note.id))) {
        noteSaver.setBase(note.id, rawBase(note));
      }
      const saved = note ? noteSaver.getBase(note.id) : undefined;
      const lock = note && unsaved?.lock ? { ...unsaved.lock, noteId: note.id } : null;
      sessionLockRef.current = lock;
      setSessionLock(lock);
      const nextContent = unsaved?.edit.content ?? saved?.content ?? '';
      const nextItems =
        unsaved?.edit.checklistItems ?? (unsaved ? saved?.checklistItems : note?.checklistItems) ?? [];
      contentRef.current = nextContent;
      checklistRef.current = nextItems;
      setSyncedNoteId(note?.id ?? null);
      setTitle(unsaved?.edit.title ?? note?.title ?? '');
      setContent(nextContent);
      setChecklistItems(nextItems);
      setSaveState(
        !note || !unsaved ? 'saved' : noteSaver.hasFailed(note.id) ? 'error' : 'dirty'
      );
      setShowIconPicker(false);
      setShowCoverPicker(false);
      setShowTagPopover(false);
      setShowReminderPopover(false);
      setShowImagePopover(false);
      setShowTypographyPopover(false);
      setShareModalOpen(false);
      setLockModalOpen(false);
      setHistoryModalOpen(false);
      setUnlockInput('');
      setUnlockError(null);
      setSlashMatch(null);
    } else if (
      note &&
      !isChunkedContent(note.content) &&
      !noteSaver.isBusy(note.id) &&
      (loadedContentChunkedRef.current ||
        note.updatedAt > (noteSaver.getBase(note.id)?.updatedAt ?? ''))
    ) {
      const wasPartial = loadedContentChunkedRef.current;
      loadedContentChunkedRef.current = false;
      // The full text, or a newer version from another device, has arrived and
      // nothing is unsaved here.
      const lock = sessionLockRef.current;
      void readNote(note, [lock]).then((next) => {
        const shown = noteSaver.getBase(note.id);
        if (
          latestNoteIdRef.current !== note.id ||
          sessionLockRef.current !== lock ||
          noteSaver.isBusy(note.id) ||
          (!wasPartial && shown && shown.updatedAt >= next.updatedAt)
        ) {
          return;
        }
        noteSaver.setBase(note.id, next);
        if (lock && isEncryptedContent(next.content)) {
          sessionLockRef.current = null; // the passphrase was changed elsewhere
          setSessionLock(null);
        }
        if (
          !shown ||
          shown.title !== next.title ||
          shown.content !== next.content ||
          !sameJson(shown.checklistItems, next.checklistItems)
        ) {
          showVersion(next);
        }
      });
    }
  }, [note?.id, note?.title, note?.content, note?.checklistItems, flushPendingSave, showVersion, note]);

  // Flush any pending save on unmount, pagehide, or tab hide so edits are never lost
  useEffect(() => {
    const flushNow = () => void flushPendingSaveRef.current();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushNow();
    };
  }, []);

  const scheduleSave = useCallback(
    (noteId: number, patch: NoteEdit) => {
      const lock = sessionLockRef.current;
      noteSaver.edit(noteId, patch, lock?.noteId === noteId ? lock : null);
      setSaveState('dirty');

      if (!autoSaveEnabled) return;

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void flushPendingSave(noteId);
      }, 600);
    },
    [autoSaveEnabled, flushPendingSave]
  );

  const handleVoiceTranscript = useCallback(
    (spoken: string) => {
      const noteId = latestNoteIdRef.current;
      if (noteId === null) return;
      const prev = contentRef.current;
      const textarea = textareaRef.current;
      let next: string;
      let nextCursor: number | null = null;

      if (
        editorModeRef.current === 'markdown' &&
        textarea &&
        document.activeElement === textarea
      ) {
        const start = textarea.selectionStart ?? prev.length;
        const end = textarea.selectionEnd ?? start;
        const before = prev.slice(0, start);
        const after = prev.slice(end);
        const leadSpace = before && !/[\s\n]$/.test(before) ? ' ' : '';
        const trailSpace = after && !/^[\s\n]/.test(after) ? ' ' : '';
        next = before + leadSpace + spoken + trailSpace + after;
        nextCursor = before.length + leadSpace.length + spoken.length;
      } else {
        const sep = prev && !/[\s\n]$/.test(prev) ? ' ' : '';
        next = prev + sep + spoken;
      }

      contentRef.current = next;
      setContent(next);
      scheduleSave(noteId, { content: next });

      if (editorModeRef.current === 'visual') {
        setVisualSyncTick((t) => t + 1);
      } else if (nextCursor !== null && textarea) {
        window.requestAnimationFrame(() => {
          textarea.setSelectionRange(nextCursor, nextCursor);
        });
      }
    },
    [scheduleSave]
  );

  const voice = useVoiceDictation({
    onFinalTranscript: handleVoiceTranscript,
  });
  const stopVoice = voice.stop;

  useEffect(() => {
    stopVoice();
  }, [note?.id, stopVoice]);

  const handleVersionRestored = useCallback(
    async (restoredNote: Note) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      noteSaver.takeDraft(restoredNote.id);

      const lock = sessionLockRef.current;
      const locks = lock?.noteId === restoredNote.id ? [lock] : [];
      const restored = await readNote(restoredNote, locks);
      const opened = !isEncryptedContent(restored.content);
      if (!opened) {
        sessionLockRef.current = null;
        setSessionLock(null);
      }
      noteSaver.setBase(restoredNote.id, restored);
      onNoteSynced?.(restoredNote);

      // History is about the text. A locked version made before checklists were
      // locked has none, so keep the checklist the note has now.
      const items = plainChecklist(checklistRef.current);
      const keepItems =
        lock && opened && restored.checklistItems.length === 0 && items.length > 0;
      showVersion(keepItems ? { ...restored, checklistItems: items } : restored);
      setSaveState('saved');
      if (keepItems) {
        noteSaver.edit(restoredNote.id, { checklistItems: items }, lock);
        await flushPendingSave(restoredNote.id);
      }
    },
    [flushPendingSave, onNoteSynced, showVersion]
  );

  const isNoteSynced = note !== null && syncedNoteId === note.id;
  const activeTitle = isNoteSynced ? title : (note?.title ?? '');
  const activeContent = isNoteSynced ? content : (note?.content ?? '');
  const activeChecklist = useMemo(
    () => (isNoteSynced ? checklistItems : (note?.checklistItems ?? [])),
    [isNoteSynced, checklistItems, note?.checklistItems]
  );

  const stats = useMemo(() => getWordStats(activeContent), [activeContent]);
  const todayDateKey = useMemo(() => toLocalDateKey(new Date()), []);

  const rollover = useMemo(() => {
    if (!note || note.isTrashed || note.isArchived || !isNoteFromToday(note)) {
      return { tasks: [], sourceDateKey: null, sourceDateLabel: '' };
    }
    if (isHtmlDocument(activeContent) || isEncryptedContent(activeContent)) {
      return { tasks: [], sourceDateKey: null, sourceDateLabel: '' };
    }
    return findPreviousUnfinishedTasks(allNotes, {
      id: note.id,
      content: activeContent,
      checklistItems: activeChecklist,
    });
  }, [note, allNotes, activeContent, activeChecklist]);

  if (!note) {
    const templates = getNoteTemplates();
    return (
      <div className="flex-1 h-full flex items-center justify-center bg-white dark:bg-[#0f1117] p-8">
        <div className="max-w-md w-full text-center space-y-5">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl">
            📝
          </div>
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Select a note or start a new page
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Use <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px]">⌘K</kbd> anytime to search notes, switch views, or run quick actions.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-left">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onCreateNote(tpl)}
                className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-zinc-50 dark:hover:bg-[#161922] transition-all"
              >
                <div className="text-lg mb-1">{tpl.icon}</div>
                <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {tpl.name}
                </div>
                <div className="text-[11px] text-zinc-400 line-clamp-1">
                  {tpl.description}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const isReadOnly = note.isTrashed;
  const isEncryptedNote = isEncryptedContent(note.content);
  const isUnlocked = Boolean(sessionLock && sessionLock.noteId === note.id);
  const isLockedView = isEncryptedNote && !isUnlocked;
  const isHtmlDoc = !isLockedView && isHtmlDocument(activeContent);
  const encryptedHint = isEncryptedNote ? getEncryptedHint(note.content) : null;
  const coverClass = getCoverClass(note.coverColor);
  const selectedTagIds = new Set(note.tags.map((t) => t.tagId));
  const activeReminders = note.reminders.filter((r) => !r.fired);

  const handleUnlockNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockInput) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      // Reports a wrong passphrase, which readNote would silently skip.
      await decryptLockedNote(note.content, unlockInput);
      const nextLock = {
        noteId: note.id,
        passphrase: unlockInput,
        hint: encryptedHint ?? '',
      };
      const opened = await readNote(note, [nextLock]);
      sessionLockRef.current = nextLock;
      setSessionLock(nextLock);
      noteSaver.setBase(note.id, opened);
      showVersion({ ...opened, title: activeTitle });
      if (note.checklistItems.length > 0 && !isReadOnly) {
        // Locked by an older version: move the readable checklist inside the lock.
        const { content: text, checklistItems: items } = opened;
        noteSaver.edit(note.id, { content: text, checklistItems: items }, nextLock);
        void flushPendingSave(note.id);
      }
      setUnlockInput('');
      toast.success('Note unlocked');
    } catch (err: unknown) {
      setUnlockError(
        err instanceof Error ? err.message : 'Incorrect passphrase or PIN'
      );
    } finally {
      setUnlocking(false);
    }
  };

  /** Save all of the open note's text with `lock`, whatever changed. */
  const saveAllWithLock = async (
    lock: NoteLock | null,
    previousLock: NoteLock | null = null
  ) => {
    noteSaver.edit(
      note.id,
      {
        content: contentRef.current,
        checklistItems: plainChecklist(checklistRef.current),
      },
      lock
    );
    try {
      return await persist(note.id, previousLock);
    } catch (err) {
      // Keep the text, but not the lock change that failed.
      noteSaver.edit(note.id, {}, previousLock);
      throw err;
    }
  };

  const showLocked = (outcome: SaveOutcome | null) => {
    sessionLockRef.current = null;
    setSessionLock(null);
    if (outcome?.stored) {
      noteSaver.setBase(note.id, outcome.stored);
      showVersion(outcome.stored);
    }
    stopVoice();
  };

  const handleLockNote = async (passphrase: string, hint: string) => {
    showLocked(await saveAllWithLock({ passphrase, hint }));
    toast.success('Note encrypted with AES-256');
  };

  const handleRelockNow = async () => {
    const activeLock = sessionLockRef.current;
    if (activeLock && activeLock.noteId === note.id) {
      showLocked(await saveAllWithLock(activeLock, activeLock));
    }
    toast.success('Note locked');
  };

  const handleChangeLockPassphrase = async (
    newPassphrase: string,
    newHint: string
  ) => {
    const nextLock = {
      noteId: note.id,
      passphrase: newPassphrase,
      hint: newHint.trim(),
    };
    await saveAllWithLock(nextLock, sessionLockRef.current);
    sessionLockRef.current = nextLock;
    setSessionLock(nextLock);
    toast.success('Encryption passphrase updated');
  };

  const handleRemoveEncryption = async () => {
    await saveAllWithLock(null, sessionLockRef.current);
    sessionLockRef.current = null;
    setSessionLock(null);
    toast.success('Encryption removed');
  };

  const chosenTasks = rollover.tasks.filter((t) => !rolloverDeselectedIds.has(t.id));
  const handlePullRollover = () => {
    if (chosenTasks.length === 0) {
      toast('Select at least one task to pull forward.');
      return;
    }
    try {
      const merged = mergeRolloverTasksIntoNote(
        { content: activeContent, checklistItems: activeChecklist },
        chosenTasks,
        rollover.sourceDateLabel
      );
      const totalPulled = merged.pulledChecklist + merged.pulledInline;
      if (totalPulled === 0) {
        toast('Those tasks are already in today’s journal.');
        return;
      }
      setContent(merged.content);
      setChecklistItems(merged.checklistItems);
      if (merged.pulledInline > 0) {
        setVisualSyncTick((t) => t + 1);
      }
      scheduleSave(note.id, {
        ...(merged.pulledInline > 0 ? { content: merged.content } : {}),
        ...(merged.pulledChecklist > 0
          ? { checklistItems: plainChecklist(merged.checklistItems) }
          : {}),
      });
      setShowRolloverPreview(false);
      setRolloverDeselectedIds(new Set());
      toast.success(
        `Rolled over ${totalPulled} ${totalPulled === 1 ? 'task' : 'tasks'} from ${rollover.sourceDateLabel}`
      );
    } catch {
      toast.error('Failed to roll over tasks');
    }
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    scheduleSave(note.id, { title: val.trim() ? val : 'Untitled Note' });
  };

  const handleContentChange = (val: string, cursorPos?: number) => {
    setContent(val);
    scheduleSave(note.id, { content: val });

    if (typeof cursorPos === 'number') {
      const beforeCursor = val.slice(0, cursorPos);
      const lineStart = beforeCursor.lastIndexOf('\n') + 1;
      const linePrefix = beforeCursor.slice(lineStart);
      const match = /(?:^|\s)\/([a-zA-Z0-9-]*)$/.exec(linePrefix);
      if (match) {
        const slashOffset = linePrefix.lastIndexOf('/');
        setSlashMatch({
          start: lineStart + slashOffset,
          end: cursorPos,
          query: match[1],
        });
        setSlashIndex(0);
      } else {
        setSlashMatch(null);
      }
    } else {
      setSlashMatch(null);
    }
  };

  const applySlashCommand = (item: SlashCommandItem) => {
    if (!slashMatch) return;
    const next =
      content.slice(0, slashMatch.start) +
      item.snippet +
      content.slice(slashMatch.end);
    const nextCursor = slashMatch.start + item.snippet.length;
    setSlashMatch(null);
    handleContentChange(next);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const handleChecklistChange = (items: ChecklistItem[]) => {
    setChecklistItems(items);
    scheduleSave(note.id, { checklistItems: plainChecklist(items) });
  };

  const handleToggleMarkdownTask = (lineIndex: number) => {
    if (isReadOnly) return;
    const lines = content.split(/\r?\n/);
    if (lineIndex < 0 || lineIndex >= lines.length) return;
    const current = lines[lineIndex];
    const toggled = current.replace(
      /^(\s*[-*+]\s+\[)([ xX])(\])/,
      (_m, p1: string, state: string, p3: string) =>
        `${p1}${state.toLowerCase() === 'x' ? ' ' : 'x'}${p3}`
    );
    lines[lineIndex] = toggled;
    handleContentChange(lines.join('\n'));
  };

  const wrapSelection = (prefix: string, suffix = '', placeholder = 'text') => {
    if (isReadOnly) return;
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const next =
      content.slice(0, start) + prefix + selected + suffix + content.slice(end);
    handleContentChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  };

  const insertLinePrefix = (prefix: string) => {
    if (isReadOnly) return;
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const next = content.slice(0, lineStart) + prefix + content.slice(lineStart);
    handleContentChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  const insertBlock = (snippet: string) => {
    if (isReadOnly) return;
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const needsLeadingNewline = start > 0 && content[start - 1] !== '\n';
    const insertion = (needsLeadingNewline ? '\n' : '') + snippet;
    const next = content.slice(0, start) + insertion + content.slice(el.selectionEnd);
    handleContentChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + insertion.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (isReadOnly) return;
    const isMod = e.metaKey || e.ctrlKey;

    if (isMod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void flushPendingSave();
      return;
    }

    if (slashMatch) {
      const filtered = filterSlashCommands(slashMatch.query);
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMatch(null);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
        return;
      }
      if (e.key === 'Enter' && filtered[slashIndex]) {
        e.preventDefault();
        applySlashCommand(filtered[slashIndex]);
        return;
      }
    }

    if (isMod && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      wrapSelection('**', '**', 'bold');
      return;
    }
    if (isMod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      wrapSelection('*', '*', 'italic');
      return;
    }
    if (isMod && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      wrapSelection('`', '`', 'code');
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = content.slice(0, start) + '  ' + content.slice(end);
      handleContentChange(next);
      window.requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
      return;
    }
    if (e.key === 'Enter') {
      const el = e.currentTarget;
      const start = el.selectionStart;
      const lineStart = content.lastIndexOf('\n', start - 1) + 1;
      const currentLine = content.slice(lineStart, start);

      const taskMatch = /^(\s*[-*+]\s+\[[ xX]\]\s+)(.*)$/.exec(currentLine);
      const bulletMatch = /^(\s*[-*+]\s+)(.*)$/.exec(currentLine);

      if (taskMatch) {
        e.preventDefault();
        if (!taskMatch[2].trim()) {
          // Empty task item -> clear prefix
          const next = content.slice(0, lineStart) + content.slice(start);
          handleContentChange(next);
          window.requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${taskMatch[1].replace(/\[[xX]\]/, '[ ]')}`;
          const next = content.slice(0, start) + prefix + content.slice(el.selectionEnd);
          handleContentChange(next);
          window.requestAnimationFrame(() =>
            el.setSelectionRange(start + prefix.length, start + prefix.length)
          );
        }
      } else if (bulletMatch) {
        e.preventDefault();
        if (!bulletMatch[2].trim()) {
          const next = content.slice(0, lineStart) + content.slice(start);
          handleContentChange(next);
          window.requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${bulletMatch[1]}`;
          const next = content.slice(0, start) + prefix + content.slice(el.selectionEnd);
          handleContentChange(next);
          window.requestAnimationFrame(() =>
            el.setSelectionRange(start + prefix.length, start + prefix.length)
          );
        }
      }
    }
  };

  const handleToggleTag = async (tagId: number) => {
    const nextIds = selectedTagIds.has(tagId)
      ? Array.from(selectedTagIds).filter((id) => id !== tagId)
      : [...Array.from(selectedTagIds), tagId];
    await onUpdateNote(note.id, { tagIds: nextIds });
  };

  const handleAddInlineTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagInput.trim()) return;
    const created = await onCreateTag(newTagInput.trim());
    setNewTagInput('');
    await onUpdateNote(note.id, {
      tagIds: [...Array.from(selectedTagIds), created.id],
    });
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderAt) return;
    await onCreateReminder(note.id, new Date(reminderAt).toISOString(), reminderMessage);
    setReminderAt('');
    setReminderMessage('');
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-white dark:bg-[#0f1117] min-w-0">
      {/* Top Toolbar */}
      <header className="h-12 px-3 flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              className="md:hidden p-1.5 -ml-1 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
              title="Back to notes"
            >
              <ChevronLeftIcon size={16} />
            </button>
          )}
          <span className="hidden 2xl:inline max-w-[140px] text-xs text-zinc-500 dark:text-zinc-400 truncate">
            {note.folder ? `${note.folder.icon} ${note.folder.name}` : 'Unfiled'}
          </span>
          <span className="hidden 2xl:inline text-zinc-300 dark:text-zinc-700 shrink-0">/</span>
          <span
            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap font-medium ${
              saveState === 'saving'
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                : saveState === 'dirty'
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'error'
              ? 'Not saved'
              : saveState === 'dirty'
              ? autoSaveEnabled
                ? 'Editing'
                : 'Unsaved'
              : 'Saved'}
          </span>
          <ToolGuideButton
            guideId={isHtmlDoc ? 'html-files' : 'notes-editor'}
            compact
          />
          {(saveState === 'error' || (!autoSaveEnabled && saveState === 'dirty')) &&
            !isReadOnly && (
            <button
              type="button"
              onClick={() => void flushPendingSave()}
              title="Save now (⌘S)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium shrink-0"
            >
              <SaveIcon size={11} />
              <span>{saveState === 'error' ? 'Try again' : 'Save'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <div className="hidden 2xl:flex shrink-0 mr-1">
            <PomodoroWidget />
          </div>

          {/* Typography & Comfort Toggles */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTypographyPopover((v) => !v)}
              title="Typography & editor toggles"
              className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <TypeIcon size={15} />
            </button>

            {showTypographyPopover && (
              <ToolbarPopover className="w-64 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Editor Appearance
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTypographyPopover(false)}
                    className="text-zinc-400 hover:text-zinc-600"
                  >
                    <XIcon size={13} />
                  </button>
                </div>

                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Font Style
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#0f1117]">
                    {(
                      [
                        { id: 'sans', label: 'Sans' },
                        { id: 'serif', label: 'Serif' },
                        { id: 'mono', label: 'Mono' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setEditorFont(f.id)}
                        className={`py-1 rounded-md text-[11px] font-medium ${
                          editorFont === f.id
                            ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Text Size
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#0f1117]">
                    {(
                      [
                        { id: 'sm', label: 'Compact' },
                        { id: 'base', label: 'Default' },
                        { id: 'lg', label: 'Large' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setEditorFontSize(s.id)}
                        className={`py-1 rounded-md text-[11px] font-medium ${
                          editorFontSize === s.id
                            ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Line Spacing
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#0f1117]">
                    {(
                      [
                        { id: 'compact', label: 'Compact' },
                        { id: 'relaxed', label: 'Relaxed' },
                        { id: 'airy', label: 'Airy' },
                      ] as const
                    ).map((lh) => (
                      <button
                        key={lh.id}
                        type="button"
                        onClick={() => setEditorLineHeight(lh.id)}
                        className={`py-1 rounded-md text-[11px] font-medium ${
                          editorLineHeight === lh.id
                            ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {lh.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 space-y-1">
                  <ToggleSwitch
                    checked={editorWidth === 'wide'}
                    onChange={() =>
                      setEditorWidth(editorWidth === 'wide' ? 'narrow' : 'wide')
                    }
                    label="Full Page Width"
                  />
                  <ToggleSwitch
                    checked={autoSaveEnabled}
                    onChange={toggleAutoSave}
                    label="Auto-Save"
                    hint={autoSaveEnabled ? 'Saves automatically' : 'Manual save (⌘S)'}
                  />
                  <ToggleSwitch
                    checked={spellCheckEnabled}
                    onChange={toggleSpellCheck}
                    label="Spellcheck"
                  />
                  <ToggleSwitch
                    checked={zenMode}
                    onChange={toggleZenMode}
                    label="Focus / Zen Mode"
                    hint="Shortcut: ⌘⇧F"
                  />
                </div>

                {onOpenAppearance && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowTypographyPopover(false);
                      onOpenAppearance();
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-950/60"
                  >
                    <PaletteIcon size={13} />
                    Open Theme &amp; Typography Studio
                  </button>
                )}
              </ToolbarPopover>
            )}
          </div>

          <button
            type="button"
            onClick={toggleZenMode}
            title={zenMode ? 'Exit Focus Mode (⌘⇧F)' : 'Focus / Zen Mode (⌘⇧F)'}
            className={`hidden md:inline-flex p-1.5 rounded-md transition-colors ${
              zenMode
                ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40'
                : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {zenMode ? <MinimizeIcon size={15} /> : <MaximizeIcon size={15} />}
          </button>

          {onToggleSplit && !zenMode && (
            <button
              type="button"
              onClick={onToggleSplit}
              title={splitOpen ? 'Close split screen reference' : 'Open split screen reference'}
              className={`hidden lg:inline-flex p-1.5 rounded-md transition-colors ${
                splitOpen
                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <ColumnsIcon size={15} />
            </button>
          )}

          {/* Voice Dictation */}
          {!isReadOnly && !isHtmlDoc && !isLockedView && (
            <VoiceDictationControl
              supported={voice.supported}
              isListening={voice.isListening}
              language={voice.language}
              onLanguageChange={voice.setLanguage}
              onToggle={voice.toggle}
              compact
            />
          )}

          {/* View Mode Segmented Control */}
          {!isHtmlDoc && (
            <div className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-[#161922] border border-zinc-200/70 dark:border-zinc-800 mr-1">
              {(
                [
                  { mode: 'visual', label: 'Visual', icon: <SparklesIcon size={12} /> },
                  { mode: 'markdown', label: 'Markdown', icon: <CodeIcon size={12} /> },
                  { mode: 'preview', label: 'Preview', icon: <EyeIcon size={12} /> },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setEditorMode(opt.mode)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    editorMode === opt.mode
                      ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {opt.icon}
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              ))}
            </div>
          )}

          {!isReadOnly && (
            <>
              <button
                type="button"
                onClick={() => onUpdateNote(note.id, { isPinned: !note.isPinned })}
                title={note.isPinned ? 'Unpin note' : 'Pin note'}
                className={`p-1.5 rounded-md transition-colors ${
                  note.isPinned
                    ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <PinIcon size={15} filled={note.isPinned} />
              </button>

              <button
                type="button"
                onClick={() => onUpdateNote(note.id, { isFavorite: !note.isFavorite })}
                title={note.isFavorite ? 'Remove favorite' : 'Favorite'}
                className={`p-1.5 rounded-md transition-colors ${
                  note.isFavorite
                    ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <StarIcon size={15} filled={note.isFavorite} />
              </button>

              {/* Reminder Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowReminderPopover((v) => !v)}
                  title="Reminders"
                  className={`relative p-1.5 rounded-md transition-colors ${
                    activeReminders.length > 0
                      ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <BellIcon size={15} />
                  {activeReminders.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-indigo-600 text-white text-[9px] flex items-center justify-center">
                      {activeReminders.length}
                    </span>
                  )}
                </button>

                {showReminderPopover && (
                  <ToolbarPopover className="w-72 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-xl p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Note Reminders
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowReminderPopover(false)}
                        className="text-zinc-400 hover:text-zinc-600"
                      >
                        <XIcon size={13} />
                      </button>
                    </div>

                    {activeReminders.length > 0 && (
                      <div className="space-y-1.5 max-h-32 overflow-y-auto">
                        {activeReminders.map((rem) => (
                          <div
                            key={rem.id}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0f1117] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                {new Date(rem.remindAt).toLocaleString()}
                              </div>
                              {rem.message && (
                                <div className="text-[11px] text-zinc-500 truncate">
                                  {rem.message}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteReminder(rem.id)}
                              className="text-zinc-400 hover:text-rose-500 shrink-0"
                            >
                              <TrashIcon size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleAddReminder} className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-2">
                      <input
                        type="datetime-local"
                        value={reminderAt}
                        onChange={(e) => setReminderAt(e.target.value)}
                        required
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-100"
                      />
                      <input
                        type="text"
                        value={reminderMessage}
                        onChange={(e) => setReminderMessage(e.target.value)}
                        placeholder="Reminder message (optional)"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-100"
                      />
                      <button
                        type="submit"
                        className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                      >
                        Set Reminder
                      </button>
                    </form>

                    {userId !== undefined && (
                      <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2">
                        <ReminderAlertsSwitch userId={userId} />
                      </div>
                    )}
                  </ToolbarPopover>
                )}
              </div>

              {!isHtmlDoc && !isLockedView && (
                <button
                  type="button"
                  onClick={() => setLockModalOpen(true)}
                  title={
                    isEncryptedNote
                      ? 'Manage AES-256 lock'
                      : 'Lock note with AES-256 passphrase'
                  }
                  className={`p-1.5 rounded-md transition-colors ${
                    isEncryptedNote
                      ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                      : 'text-zinc-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <LockIcon size={15} />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isEncryptedNote) {
                    toast.error(
                      'Remove encryption before sharing this note publicly.'
                    );
                    return;
                  }
                  setShareModalOpen(true);
                }}
                title={
                  isEncryptedNote
                    ? 'Locked notes cannot be publicly shared'
                    : 'Share public link'
                }
                className={`p-1.5 rounded-md transition-colors ${
                  isEncryptedNote
                    ? 'text-zinc-300 dark:text-zinc-600'
                    : 'text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <ShareIcon size={15} />
              </button>

              {!isHtmlDoc && !isLockedView && (
                <button
                  type="button"
                  onClick={() => setFlashcardsModalOpen(true)}
                  title="Turn this note into SM-2 Flashcards"
                  className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <GraduationCapIcon size={15} />
                </button>
              )}

              {!isHtmlDoc && !isLockedView && (
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(true)}
                  title="Version History (Time Machine)"
                  className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <HistoryIcon size={15} />
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  exportNoteAsMarkdown({
                    ...note,
                    title: activeTitle,
                    content: activeContent,
                    checklistItems: activeChecklist,
                  })
                }
                title="Export as Markdown (.md)"
                className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <DownloadIcon size={15} />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isLockedView) {
                    toast.error('Unlock this note before exporting to PDF.');
                    return;
                  }
                  exportNoteToPdf({
                    title: activeTitle || note.title,
                    icon: note.icon,
                    content: activeContent,
                    folderName: note.folder?.name ?? null,
                    noteDate: note.noteDate,
                    tags: note.tags.map((nt) => nt.tag.name),
                    checklistItems: activeChecklist,
                    font: editorFont,
                    fontSize: editorFontSize,
                    lineHeight: editorLineHeight,
                    accentColor,
                    isHtmlDoc,
                  });
                }}
                title={isLockedView ? 'Unlock note before PDF export' : 'Export clean PDF / Print'}
                className={`p-1.5 rounded-md transition-colors ${
                  isLockedView
                    ? 'text-zinc-300 dark:text-zinc-600'
                    : 'text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <PrinterIcon size={15} />
              </button>

              <button
                type="button"
                onClick={() => onDuplicateNote(note.id)}
                title="Duplicate note"
                className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <CopyIcon size={15} />
              </button>

              <button
                type="button"
                onClick={() => onUpdateNote(note.id, { isArchived: !note.isArchived })}
                title={note.isArchived ? 'Unarchive' : 'Archive'}
                className={`p-1.5 rounded-md transition-colors ${
                  note.isArchived
                    ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <ArchiveIcon size={15} />
              </button>

              <button
                type="button"
                onClick={() => onTrashNote(note)}
                title="Move to trash"
                className="p-1.5 rounded-md text-zinc-500 hover:text-rose-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <TrashIcon size={15} />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Live Voice Dictation Banner */}
      {voice.isListening && !isReadOnly && !isHtmlDoc && !isLockedView && (
        <VoiceInterimBanner
          language={voice.language}
          interimTranscript={voice.interimTranscript}
          onStop={voice.stop}
        />
      )}

      {/* Unlocked Encrypted Note Banner */}
      {isEncryptedNote && isUnlocked && !isReadOnly && (
        <div className="px-6 py-2 bg-amber-50 dark:bg-amber-950/35 border-b border-amber-200/80 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <LockIcon size={13} />
            <span>
              Unlocked with AES-256 — edits automatically re-encrypt before saving.
            </span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLockModalOpen(true)}
              className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-800 text-[11px] font-medium hover:bg-amber-100 dark:hover:bg-amber-950/60"
            >
              Manage Lock
            </button>
            <button
              type="button"
              onClick={() => void handleRelockNow()}
              className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold"
            >
              Lock Now
            </button>
          </div>
        </div>
      )}

      {/* Trash Banner */}
      {isReadOnly && (
        <div className="px-6 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900/60 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-rose-700 dark:text-rose-300">
            This note is in Trash. Restore it to make edits.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRestoreNote(note)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50"
            >
              <RotateCcwIcon size={12} />
              <span>Restore</span>
            </button>
            <button
              type="button"
              onClick={() => onDeletePermanently(note)}
              className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
            >
              Delete Forever
            </button>
          </div>
        </div>
      )}

      {/* Cover Banner */}
      {coverClass && <div className={`h-20 w-full shrink-0 ${coverClass}`} />}

      {/* Page Header & Metadata */}
      <div className="px-6 pt-5 pb-3 border-b border-zinc-200/70 dark:border-zinc-800/70 space-y-3 shrink-0">
        {/* Icon + Cover Controls + Title */}
        <div className="flex items-start gap-3">
          <div className="relative">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setShowIconPicker((v) => !v)}
              title="Change page icon"
              className="h-9 w-9 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-[#161922] flex items-center justify-center text-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {note.icon ? note.icon : <SmileIcon size={16} className="text-zinc-400" />}
            </button>

            {showIconPicker && (
              <div className="absolute left-0 top-full mt-1.5 z-30 w-52 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-lg">
                <div className="grid grid-cols-6 gap-1">
                  {PAGE_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => {
                        setShowIconPicker(false);
                        void onUpdateNote(note.id, { icon: ic });
                      }}
                      className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-base"
                    >
                      {ic}
                    </button>
                  ))}
                </div>
                {note.icon && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowIconPicker(false);
                      void onUpdateNote(note.id, { icon: null });
                    }}
                    className="mt-2 w-full py-1 text-[11px] text-zinc-500 hover:text-rose-500 border-t border-zinc-200 dark:border-zinc-800"
                  >
                    Remove icon
                  </button>
                )}
              </div>
            )}
          </div>

          {/* The invisible copy of the title makes the box as tall as its text. */}
          <div className="flex-1 min-w-0 grid text-2xl font-bold tracking-tight">
            <div
              aria-hidden="true"
              className="invisible [grid-area:1/1] min-w-0 whitespace-pre-wrap break-words"
            >
              {activeTitle || ' '}
            </div>
            <textarea
              rows={1}
              value={activeTitle}
              disabled={isReadOnly}
              onChange={(e) => handleTitleChange(e.target.value.replace(/[\r\n]+/g, ' '))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              placeholder="Untitled Note"
              aria-label="Note title"
              className="[grid-area:1/1] w-full h-full resize-none overflow-hidden break-words bg-transparent text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-300 dark:placeholder:text-zinc-600 focus:outline-none"
            />
          </div>

          {!isReadOnly && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowCoverPicker((v) => !v)}
                className="text-[11px] px-2 py-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {note.coverColor ? 'Cover' : '+ Cover'}
              </button>
              {showCoverPicker && (
                <div className="absolute right-0 top-full mt-1 z-30 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-lg flex items-center gap-1.5">
                  {COVER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id ?? 'none'}
                      type="button"
                      title={opt.label}
                      onClick={() => {
                        setShowCoverPicker(false);
                        void onUpdateNote(note.id, { coverColor: opt.id });
                      }}
                      className={`w-6 h-6 rounded-md ${opt.className} ${
                        note.coverColor === opt.id ? 'ring-2 ring-indigo-500 ring-offset-1' : ''
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Properties Strip: Folder, Note Date, Tags */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Notebook Select */}
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-zinc-100/80 dark:bg-[#161922] text-zinc-700 dark:text-zinc-300">
            <FolderIcon size={12} className="text-zinc-400" />
            <select
              disabled={isReadOnly}
              value={note.folderId ?? ''}
              onChange={(e) =>
                void onUpdateNote(note.id, {
                  folderId: e.target.value ? parseInt(e.target.value, 10) : null,
                })
              }
              className="bg-transparent text-xs focus:outline-none cursor-pointer"
            >
              <option value="" className="dark:bg-[#161922]">
                Unfiled
              </option>
              {folders.map((f) => (
                <option key={f.id} value={f.id} className="dark:bg-[#161922]">
                  {f.icon} {f.name}
                </option>
              ))}
            </select>
          </div>

          {/* Note Date */}
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-zinc-100/80 dark:bg-[#161922] text-zinc-700 dark:text-zinc-300">
            <CalendarIcon size={12} className="text-zinc-400" />
            <input
              type="date"
              disabled={isReadOnly}
              value={toLocalDateInputValue(note.noteDate)}
              onChange={(e) => {
                if (!e.target.value) return;
                void onUpdateNote(note.id, {
                  noteDate: new Date(`${e.target.value}T12:00:00`).toISOString(),
                });
              }}
              className="bg-transparent text-xs focus:outline-none"
            />
          </div>

          {/* Tags */}
          {note.tags.map((nt) => (
            <span
              key={nt.tagId}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 text-xs"
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: nt.tag.color }}
              />
              <span>#{nt.tag.name}</span>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => void handleToggleTag(nt.tagId)}
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <XIcon size={11} />
                </button>
              )}
            </span>
          ))}

          {!isReadOnly && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowTagPopover((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 text-xs"
              >
                <TagIcon size={11} />
                <span>Add tag</span>
              </button>

              {showTagPopover && (
                <div className="absolute left-0 top-full mt-1.5 w-56 z-30 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-xl p-2 space-y-2">
                  <div className="max-h-36 overflow-y-auto space-y-0.5">
                    {tags.map((t) => {
                      const active = selectedTagIds.has(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => void handleToggleTag(t.id)}
                          className="w-full flex items-center justify-between px-2 py-1 rounded-md text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: t.color }}
                            />
                            <span className="truncate">#{t.name}</span>
                          </span>
                          {active && <CheckIcon size={12} className="text-indigo-500" />}
                        </button>
                      );
                    })}
                  </div>
                  <form
                    onSubmit={handleAddInlineTag}
                    className="flex gap-1 pt-1.5 border-t border-zinc-200 dark:border-zinc-800"
                  >
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      placeholder="Create tag..."
                      className="flex-1 px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 rounded bg-indigo-600 text-white text-xs"
                    >
                      <PlusIcon size={12} />
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Markdown Formatting Toolbar (shown in Markdown mode only) */}
        {!isReadOnly && !isHtmlDoc && !isLockedView && editorMode === 'markdown' && (
          <div className="flex flex-wrap items-center gap-0.5 pt-1 text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => insertLinePrefix('# ')}
              title="Heading 1"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <HeadingIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('**', '**', 'bold')}
              title="Bold (⌘B)"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <BoldIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('*', '*', 'italic')}
              title="Italic (⌘I)"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ItalicIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('~~', '~~', 'strike')}
              title="Strikethrough"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <StrikethroughIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('`', '`', 'code')}
              title="Inline code (⌘E)"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <CodeIcon size={14} />
            </button>
            <span className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
            <button
              type="button"
              onClick={() => insertLinePrefix('- ')}
              title="Bullet list"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ListIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => insertLinePrefix('1. ')}
              title="Numbered list"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ListOrderedIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => insertLinePrefix('- [ ] ')}
              title="Task checkbox"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <CheckSquareIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => insertLinePrefix('> ')}
              title="Blockquote"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <QuoteIcon size={14} />
            </button>
            <span className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
            <button
              type="button"
              onClick={() => wrapSelection('[', '](https://)', 'link text')}
              title="Insert link"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <LinkIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                insertBlock('| Column 1 | Column 2 |\n| --- | --- |\n| Cell | Cell |\n')
              }
              title="Insert table"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <TableIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => insertBlock('```ts\n// code here\n```\n')}
              title="Code block"
              className="px-1.5 py-1 rounded text-[11px] font-mono hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {'{}'}
            </button>
            <button
              type="button"
              onClick={() => insertBlock('---\n')}
              title="Divider"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <MinusIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                insertBlock(':::toggle Toggle Title\nInside details...\n:::\n')
              }
              title="Collapsible toggle block"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ChevronRightIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                insertBlock('> [!info] Key Note\n> Add highlighted context here.\n')
              }
              title="Callout banner"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <InfoIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('[[', ']]', 'Note Title')}
              title="Wiki-link [[Note]]"
              className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <Link2Icon size={14} />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowImagePopover((v) => !v)}
                title="Insert image"
                className="p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <ImageIcon size={14} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setUploadingImage(true);
                  try {
                    const { publicUrl, compression } =
                      await uploadsApi.uploadFileWithStats(file);
                    const alt = file.name.replace(/\.[^.]+$/, '') || 'image';
                    insertBlock(`![${alt}](${publicUrl})\n`);
                    setShowImagePopover(false);
                    if (compression.wasCompressed) {
                      const pct = Math.round(
                        ((compression.originalBytes - compression.compressedBytes) /
                          compression.originalBytes) *
                          100
                      );
                      toast.success(`Image uploaded (saved ${pct}% via WebP)`);
                    } else {
                      toast.success('Image uploaded');
                    }
                  } catch (err: unknown) {
                    const msg =
                      (err as { response?: { data?: { error?: string } } })
                        ?.response?.data?.error ||
                      (err instanceof Error ? err.message : 'Image upload failed');
                    toast.error(msg);
                  } finally {
                    setUploadingImage(false);
                  }
                }}
              />

              {showImagePopover && (
                <div className="absolute left-0 top-full mt-1.5 w-64 z-30 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Insert Image
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowImagePopover(false)}
                      className="text-zinc-400 hover:text-zinc-600"
                    >
                      <XIcon size={12} />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium disabled:opacity-50"
                  >
                    <UploadIcon size={13} />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload File (R2)'}</span>
                  </button>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!imageUrlInput.trim()) return;
                      const alt = imageAltInput.trim() || 'image';
                      insertBlock(`![${alt}](${imageUrlInput.trim()})\n`);
                      setImageUrlInput('');
                      setImageAltInput('');
                      setShowImagePopover(false);
                    }}
                    className="space-y-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800"
                  >
                    <input
                      type="url"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="Or paste https:// image URL"
                      className="w-full px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={imageAltInput}
                      onChange={(e) => setImageAltInput(e.target.value)}
                      placeholder="Alt text (optional)"
                      className="w-full px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="w-full py-1 rounded border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Insert URL
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Keyword Search Highlight Banner */}
      {highlightKeyword.trim() && !isLockedView && !isHtmlDoc && (() => {
        const kw = highlightKeyword.trim();
        const cnt = countKeywordOccurrences(
          `${activeTitle}\n${activeContent}\n${activeChecklist.map((c) => c.text).join('\n')}`,
          kw
        );
        return (
          <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 min-w-0">
              <SearchIcon size={12} className="shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="truncate">
                Keyword:{' '}
                <strong className="font-semibold">&ldquo;{kw}&rdquo;</strong> ·{' '}
                {cnt} {cnt === 1 ? 'match' : 'matches'} in this note
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {editorMode !== 'preview' && cnt > 0 && (
                <button
                  type="button"
                  onClick={() => setEditorMode('preview')}
                  className="px-2 py-0.5 rounded bg-amber-200/80 dark:bg-amber-800/60 text-amber-950 dark:text-amber-100 hover:bg-amber-300/80 dark:hover:bg-amber-700/60 font-medium transition-colors"
                >
                  Highlight in Preview
                </button>
              )}
              <button
                type="button"
                onClick={() => setView('search')}
                className="px-2 py-0.5 rounded border border-amber-300/90 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 font-medium transition-colors"
              >
                ← Back to Search
              </button>
              <button
                type="button"
                onClick={() => setHighlightKeyword('')}
                title="Clear keyword highlight"
                className="p-0.5 rounded text-amber-700 dark:text-amber-300 hover:bg-amber-200/60 dark:hover:bg-amber-800/50 transition-colors"
              >
                <XIcon size={12} />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Daily Journal Auto-Rollover Banner */}
      {!isLockedView &&
        !isHtmlDoc &&
        !isReadOnly &&
        rollover.tasks.length > 0 &&
        rollover.sourceDateKey &&
        dismissedRolloverKey !== `${todayDateKey}:${rollover.sourceDateKey}` &&
        !isRolloverDismissedToday(userId, todayDateKey, rollover.sourceDateKey) && (
            <div className="px-4 py-2 bg-indigo-50/85 dark:bg-indigo-950/35 border-b border-indigo-200/80 dark:border-indigo-900/60 shrink-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-indigo-950 dark:text-indigo-100 min-w-0">
                  <span aria-hidden="true">☀️</span>
                  <span className="font-medium truncate">
                    {rollover.tasks.length} unfinished{' '}
                    {rollover.tasks.length === 1 ? 'task' : 'tasks'} from{' '}
                    <strong>{rollover.sourceDateLabel}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRolloverPreview((v) => !v)}
                    className="text-[11px] font-medium text-indigo-600 dark:text-indigo-300 hover:underline shrink-0"
                  >
                    {showRolloverPreview ? 'Hide list' : 'Review'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={chosenTasks.length === 0}
                    onClick={handlePullRollover}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold disabled:opacity-50 transition-colors"
                  >
                    {showRolloverPreview
                        ? `Pull Selected (${chosenTasks.length})`
                        : `Pull All (${rollover.tasks.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      dismissRolloverToday(userId, todayDateKey, rollover.sourceDateKey ?? '');
                      setDismissedRolloverKey(`${todayDateKey}:${rollover.sourceDateKey}`);
                    }}
                    title="Dismiss for today"
                    className="p-1 rounded text-indigo-500 hover:bg-indigo-200/50 dark:hover:bg-indigo-900/50 transition-colors"
                  >
                    <XIcon size={12} />
                  </button>
                </div>
              </div>

              {showRolloverPreview && (
                <div className="grid sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pt-1 border-t border-indigo-200/60 dark:border-indigo-900/50">
                  {rollover.tasks.map((task) => {
                    const checked = !rolloverDeselectedIds.has(task.id);
                    return (
                      <label
                        key={task.id}
                        className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#0f1117]/70 border border-indigo-100 dark:border-indigo-900/40 text-[11px] cursor-pointer min-w-0"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setRolloverDeselectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(task.id)) next.delete(task.id);
                              else next.add(task.id);
                              return next;
                            })
                          }
                          className="h-3.5 w-3.5 rounded accent-indigo-600 shrink-0"
                        />
                        <span className="truncate flex-1 text-zinc-800 dark:text-zinc-200">
                          {task.text}
                        </span>
                        <span className="text-[9px] uppercase tracking-wider text-zinc-400 shrink-0">
                          {task.source === 'checklist' ? 'Checklist' : 'Note'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

      {/* Editor & Preview Area */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {isLockedView ? (
          <div className="flex-1 flex items-center justify-center p-6 bg-zinc-50/60 dark:bg-[#0d0f15]">
            <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] p-7 shadow-lg space-y-5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <LockIcon size={22} />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  AES-256 Encrypted Note
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Enter your passphrase or PIN to decrypt this note inside your browser.
                </p>
                {encryptedHint && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-lg px-2.5 py-1.5 mt-2">
                    <strong>Hint:</strong> {encryptedHint}
                  </p>
                )}
              </div>

              {unlockError && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
                  {unlockError}
                </div>
              )}

              <form onSubmit={handleUnlockNote} className="space-y-3">
                <input
                  type="password"
                  value={unlockInput}
                  onChange={(e) => setUnlockInput(e.target.value)}
                  placeholder="Enter passphrase or PIN"
                  autoFocus
                  required
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 text-center focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={unlocking}
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {unlocking ? 'Decrypting...' : 'Unlock Note'}
                </button>
              </form>
            </div>
          </div>
        ) : loadingFullNote || isChunkedContent(content) ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="w-7 h-7 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
            <div className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              Loading full document...
            </div>
            <div className="text-xs text-zinc-400">
              Fetching large HTML content from storage
            </div>
          </div>
        ) : isHtmlDoc ? (
          <HtmlDocumentViewer
            title={activeTitle || note.title}
            rawHtml={extractRawHtml(activeContent)}
            readOnly={isReadOnly}
            onUpdateRawHtml={(nextRaw) =>
              handleContentChange(wrapHtmlDocument(nextRaw))
            }
            onConvertToEditableNote={(newTitle, md) =>
              onConvertHtmlToNote(newTitle, md, note.folderId)
            }
          />
        ) : !isReadOnly && editorMode === 'visual' ? (
          <VisualBlockEditor
            onOpenWikiLink={onOpenOrCreateWikiLink}
            key={`${note.id}-visual-${visualSyncTick}`}
            initialMarkdown={activeContent}
            readOnly={isReadOnly}
            spellCheck={spellCheckEnabled}
            fontClass={
              editorFont === 'serif'
                ? 'font-serif'
                : editorFont === 'mono'
                ? 'font-mono'
                : 'font-sans'
            }
            sizeClass={
              editorFontSize === 'sm'
                ? 'text-xs'
                : editorFontSize === 'lg'
                ? 'text-base'
                : 'text-sm'
            }
            widthClass={`${
              editorWidth === 'narrow' ? 'max-w-3xl mx-auto w-full' : 'w-full'
            } ${
              editorLineHeight === 'compact'
                ? 'leading-snug'
                : editorLineHeight === 'airy'
                ? 'leading-loose'
                : 'leading-relaxed'
            }`}
            onChangeMarkdown={(md) => handleContentChange(md)}
            onUploadImage={(file) => uploadsApi.uploadFile(file)}
            onManualSave={() => void flushPendingSave()}
          />
        ) : (
          <>
            {!isReadOnly && editorMode === 'markdown' && (
              <div className="w-full lg:w-1/2 border-r border-zinc-200/70 dark:border-zinc-800/70 h-full flex flex-col relative">
                <textarea
                  ref={textareaRef}
                  value={activeContent}
                  disabled={isReadOnly}
                  spellCheck={spellCheckEnabled}
                  onChange={(e) =>
                    handleContentChange(e.target.value, e.target.selectionStart)
                  }
                  onKeyDown={handleEditorKeyDown}
                  placeholder="Write in Markdown... Type / for slash commands, [[Note]] for wiki-links, :::toggle for collapsible blocks."
                  className={`flex-1 resize-none bg-transparent px-6 py-4 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none ${
                    editorLineHeight === 'compact'
                      ? 'leading-snug'
                      : editorLineHeight === 'airy'
                      ? 'leading-loose'
                      : 'leading-relaxed'
                  } ${
                    editorWidth === 'narrow' ? 'max-w-3xl mx-auto w-full' : 'w-full'
                  } ${
                    editorFont === 'serif'
                      ? 'font-serif'
                      : editorFont === 'mono'
                      ? 'font-mono'
                      : 'font-sans'
                  } ${
                    editorFontSize === 'sm'
                      ? 'text-xs'
                      : editorFontSize === 'lg'
                      ? 'text-base'
                      : 'text-sm'
                  }`}
                />

                {slashMatch && !isReadOnly && (
                  <div className="absolute left-6 bottom-4 z-40">
                    <SlashCommandMenu
                      query={slashMatch.query}
                      activeIndex={slashIndex}
                      onSelect={applySlashCommand}
                      onHover={setSlashIndex}
                    />
                  </div>
                )}
              </div>
            )}

            <div
              className={`${
                !isReadOnly && editorMode === 'markdown'
                  ? 'w-1/2 hidden lg:block'
                  : 'w-full'
              } h-full overflow-y-auto px-6 py-4 bg-zinc-50/30 dark:bg-[#0d0f15]`}
            >
              <div
                className={`${
                  editorWidth === 'narrow' ? 'max-w-3xl mx-auto' : ''
                } ${
                  editorFont === 'serif'
                    ? 'font-serif'
                    : editorFont === 'mono'
                    ? 'font-mono'
                    : 'font-sans'
                } ${
                  editorLineHeight === 'compact'
                    ? 'leading-snug'
                    : editorLineHeight === 'airy'
                    ? 'leading-loose'
                    : 'leading-relaxed'
                }`}
              >
                <MarkdownPreview
                  content={activeContent}
                  onToggleTask={isReadOnly ? undefined : handleToggleMarkdownTask}
                  onOpenWikiLink={onOpenOrCreateWikiLink}
                  highlightQuery={highlightKeyword.trim() || undefined}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Checklist Panel (hidden while note is AES-locked) */}
      {!isLockedView && (
        <ChecklistPanel
          items={activeChecklist}
          disabled={isReadOnly}
          onChange={handleChecklistChange}
        />
      )}

      {/* Backlinks & Outgoing Wiki-Links (hidden while note is AES-locked) */}
      {!isLockedView && (
        <BacklinksPanel
          currentNote={note}
          content={activeContent}
          allNotes={allNotes}
          onOpenOrCreateWikiLink={onOpenOrCreateWikiLink}
        />
      )}

      {/* Footer Status Bar */}
      <footer className="h-8 px-6 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500 shrink-0">
        <div className="flex items-center gap-4 tabular-nums">
          <span>{stats.words} words</span>
          <span>{stats.chars} chars</span>
          {stats.readingMinutes > 0 && <span>{stats.readingMinutes} min read</span>}
        </div>
        <div>
          {!isHtmlDoc && !isLockedView && !isReadOnly ? (
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              title="Open Version History (Time Machine)"
              className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              <HistoryIcon size={11} />
              <span>Updated {new Date(note.updatedAt).toLocaleString()}</span>
            </button>
          ) : (
            <span>Updated {new Date(note.updatedAt).toLocaleString()}</span>
          )}
        </div>
      </footer>

      {shareModalOpen && (
        <ShareNoteModal
          noteId={note.id}
          noteTitle={title}
          isHtml={isHtmlDoc}
          onClose={() => setShareModalOpen(false)}
        />
      )}

      {lockModalOpen && (
        <LockNoteModal
          noteTitle={title}
          isCurrentlyEncrypted={isEncryptedNote}
          currentHint={sessionLock?.hint || encryptedHint}
          onClose={() => setLockModalOpen(false)}
          onLock={handleLockNote}
          onRelockNow={handleRelockNow}
          onChangePassphrase={handleChangeLockPassphrase}
          onRemoveEncryption={handleRemoveEncryption}
        />
      )}

      {flashcardsModalOpen && !isHtmlDoc && !isLockedView && (
        <Suspense fallback={null}>
          <NoteFlashcardsModal
            open={flashcardsModalOpen}
            note={{
              ...note,
              title: activeTitle || note.title,
              content: activeContent,
            }}
            onClose={() => setFlashcardsModalOpen(false)}
            onOpenStudyHub={() => {
              setFlashcardsModalOpen(false);
              setView('study');
            }}
          />
        </Suspense>
      )}
      {historyModalOpen && !isHtmlDoc && !isLockedView && (
        <Suspense fallback={null}>
          <NoteHistoryModal
            noteId={note.id}
            currentTitle={activeTitle || note.title}
            currentContent={activeContent}
            currentUpdatedAt={note.updatedAt}
            isEncryptedNote={isEncryptedNote}
            sessionPassphrase={
              sessionLock && sessionLock.noteId === note.id
                ? sessionLock.passphrase
                : null
            }
            onFlushBeforeSnapshot={() => flushPendingSave()}
            onRestored={(restored) => void handleVersionRestored(restored)}
            onClose={() => setHistoryModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
