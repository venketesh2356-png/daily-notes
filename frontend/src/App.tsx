import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { CancelledError, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { authApi } from './api/auth';
import { foldersApi } from './api/folders';
import { notesApi } from './api/notes';
import { ALL_NOTES, joinOlder } from './utils/paging';
import type { CreateNotePayload, GetNotesParams, UpdateNotePayload } from './api/notes';
import { remindersApi } from './api/reminders';
import { tagsApi } from './api/tags';
import { resetUploadStatusCache } from './api/uploads';
import { workspaceApi } from './api/workspace';
import AmbientAudioDock from './components/workspace/AmbientAudioDock';
import CommandHubView from './components/workspace/CommandHubView';
import MobileBottomNav from './components/workspace/MobileBottomNav';
import NavigationBar from './components/workspace/NavigationBar';
import Sidebar from './components/workspace/Sidebar';
import { MinimizeIcon, WifiOffIcon } from './components/ui/Icons';
import {
  ChunkErrorBoundary,
  LazyViewFallback,
} from './components/ui/LazyBoundary';
import { useOfflineAndPwa } from './hooks/useOfflineAndPwa';
import { useReminderPoller } from './hooks/useReminderPoller';
import { useUIStore } from './store/uiStore';
import type { Folder, Note, ReminderRepeat, Tag, User } from './types';
import {
  buildNavUrl,
  DEFAULT_NAV_ENTRY,
  getNavHistoryState,
  getViewLabel,
  isOsFullView as checkIsOsFullView,
  navEntryKey,
  normalizeNavEntry,
  parseNavFromSearch,
  readStoredNavMaxIdx,
  writeStoredNavMaxIdx,
  type NavEntry,
} from './utils/navigation';
import {
  flushModules,
  forgetModules,
  getModuleStatus,
  hasUnsavedModules,
  setModuleUser,
  subscribeModules,
  wouldLoseModules,
} from './utils/cloudModules';
import { clearDriveToken, saveDriveMeta } from './utils/googleDrive';
import { clearRecentKeywords } from './utils/keywordSearch';
import { plainChecklist } from './utils/merge';
import {
  getConflict,
  noteSaver,
  OTHER_DEVICE_MESSAGE,
  saveWithMerge,
  type NoteVersionBase,
} from './utils/noteSaver';
import {
  createSampleSharePayload,
  loadPendingShare,
  stashUrlShareFromLocation,
  type PendingSharePayload,
} from './utils/shareTarget';
import {
  buildDailyJournalTemplate,
  hasAutoCreatedToday,
  markAutoCreatedToday,
  toLocalDateKey,
} from './utils/dailyRollover';
import {
  hasCompletedFeatureTour,
  markFeatureTourCompleted,
} from './utils/featureTour';
import { isChunkedContent, isHtmlDocument } from './utils/htmlImport';
import {
  canRetryLater,
  claimOfflineData,
  clearAllOfflineData,
  enqueueOfflineCreateNote,
  enqueueOfflineUpdateNote,
  flushOfflineQueue,
  getOfflineQueueCount,
  hasQueuedNoteUpdate,
  isNetworkError,
  offlineCacheGet,
  offlineCacheSet,
  withOfflineCache,
} from './utils/offlineStore';
import { resumePush, turnOffPush } from './utils/pushDevice';
import type { NoteTemplate } from './utils/templates';

const Login = lazy(() => import('./pages/Login'));
const AppearanceStudioModal = lazy(() => import('./components/workspace/AppearanceStudioModal'));
const CalendarView = lazy(() => import('./components/workspace/CalendarView'));
const CanvasStudioView = lazy(() => import('./components/workspace/CanvasStudioView'));
const CommandPalette = lazy(() => import('./components/workspace/CommandPalette'));
const FilesVaultView = lazy(() => import('./components/workspace/FilesVaultView'));
const FinanceView = lazy(() => import('./components/workspace/FinanceView'));
const GuidedTourOverlay = lazy(() => import('./components/workspace/GuidedTourOverlay'));
const ImportHtmlModal = lazy(() => import('./components/workspace/ImportHtmlModal'));
const InsightsView = lazy(() => import('./components/workspace/InsightsView'));
const KeywordSearchView = lazy(() => import('./components/workspace/KeywordSearchView'));
const KnowledgeGraphView = lazy(() => import('./components/workspace/KnowledgeGraphView'));
const NoteEditorPane = lazy(() => import('./components/editor/NoteEditorPane'));
const NoteListPane = lazy(() => import('./components/workspace/NoteListPane'));
const SettingsModal = lazy(() => import('./components/workspace/SettingsModal'));
const ShareCaptureModal = lazy(() => import('./components/workspace/ShareCaptureModal'));
const SplitReferencePane = lazy(() => import('./components/editor/SplitReferencePane'));
const StudyHubView = lazy(() => import('./components/workspace/StudyHubView'));
const TaskBoardView = lazy(() => import('./components/workspace/TaskBoardView'));
const TemplateGalleryModal = lazy(() => import('./components/workspace/TemplateGalleryModal'));
const ToolGuideModal = lazy(() => import('./components/ui/ToolGuideModal'));
const VaultView = lazy(() => import('./components/workspace/VaultView'));
const WorkToolkitView = lazy(() => import('./components/workspace/WorkToolkitView'));

const LIST_START = 150;
const NO_NOTES: Note[] = [];
// Not under 'notes', which is refreshed after every save.
const EVERY_NOTE_KEY = ['every-note'];

export default function App() {
  const queryClient = useQueryClient();
  const [authToken, setAuthToken] = useState<string | null>(() =>
    localStorage.getItem('authToken')
  );
  const [user, setUser] = useState<User | null>(null);
  const [verifyingAuth, setVerifyingAuth] = useState<boolean>(() =>
    Boolean(localStorage.getItem('authToken'))
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importHtmlOpen, setImportHtmlOpen] = useState(false);
  const [templateGalleryOpen, setTemplateGalleryOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [pendingShare, setPendingShare] = useState<PendingSharePayload | null>(
    null
  );
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitNoteId, setSplitNoteId] = useState<number | null>(null);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const syncingRef = useRef(false);
  const autoCreatingTodayRef = useRef(false);
  const navReadyRef = useRef(false);
  const navIndexRef = useRef(0);
  const navMaxIndexRef = useRef(0);
  const lastNavKeyRef = useRef<string | null>(null);
  const replaceNextNavRef = useRef(false);
  const tourOpenRef = useRef(false);
  const navEntriesRef = useRef<NavEntry[]>([]);
  const [navMeta, setNavMeta] = useState<{ idx: number; maxIdx: number }>(() => {
    if (typeof window === 'undefined') return { idx: 0, maxIdx: 0 };
    const saved = getNavHistoryState(window.history.state);
    const idx = saved?.idx ?? 0;
    const maxIdx = Math.max(idx, readStoredNavMaxIdx());
    return { idx, maxIdx };
  });

  const {
    isOnline,
    pendingCount,
    canInstallPrompt,
    isIosInstallable,
    triggerInstall,
  } = useOfflineAndPwa();

  const {
    activeView,
    activeFolderId,
    activeTagId,
    selectedNoteId,
    setSelectedNoteId,
    searchQuery,
    sortBy,
    setView,
    applyNavEntry,
    sidebarCollapsed,
    toggleSidebar,
    setCommandPaletteOpen,
    commandPaletteOpen,
    zenMode,
    toggleZenMode,
    setZenMode,
    setEditorMode,
    setHighlightKeyword,
    activeToolGuideId,
  } = useUIStore();

  // Verify stored token on mount and listen for 401 unauthorized events
  useEffect(() => {
    const handleUnauthorized = () => {
      setModuleUser(null, queryClient);
      setAuthToken(null);
      setUser(null);
      setVerifyingAuth(false);
      queryClient.clear();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);

    if (!authToken || user) {
      return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
    }

    let cancelled = false;
    authApi
      .verify()
      .then(async (res) => {
        await claimOfflineData(res.user);
        if (!cancelled) {
          setModuleUser(res.user.id, queryClient);
          setUser(res.user);
          setVerifyingAuth(false); // same update: setting the user cancels this effect
        }
      })
      .catch(async (err) => {
        if (cancelled) return;
        if (isNetworkError(err)) {
          const cachedUser = await offlineCacheGet<User>('auth:user');
          if (cachedUser && !cancelled) {
            setModuleUser(cachedUser.id, queryClient);
            setUser(cachedUser);
            setVerifyingAuth(false); // same update: setting the user cancels this effect
            return;
          }
        }
        if (!cancelled) {
          localStorage.removeItem('authToken');
          setAuthToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setVerifyingAuth(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [authToken, user, queryClient]);

  const isAuthenticated = Boolean(authToken && user);
  const moduleProblem = useSyncExternalStore(
    subscribeModules,
    getModuleStatus
  ).problem;

  useEffect(() => {
    tourOpenRef.current = tourOpen;
  }, [tourOpen]);

  const handleGoBack = useCallback(() => {
    if (navIndexRef.current > 0) {
      window.history.back();
    }
  }, []);

  const handleGoForward = useCallback(() => {
    if (navIndexRef.current < navMaxIndexRef.current) {
      window.history.forward();
    }
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Command Palette), Cmd/Ctrl+Shift+K (Keyword Search), Cmd/Ctrl+\ (Sidebar), Cmd/Ctrl+Shift+F (Zen Mode), Alt+←/→ or Cmd/Ctrl+[/] (Back/Forward)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isMod && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(false);
        setZenMode(false);
        setView('search');
      } else if (isMod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (isMod && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
      } else if (isMod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleZenMode();
      } else if (isAuthenticated && !isTyping) {
        if (
          (e.altKey && !isMod && e.key === 'ArrowLeft') ||
          (isMod && !e.altKey && !e.shiftKey && e.key === '[')
        ) {
          e.preventDefault();
          handleGoBack();
        } else if (
          (e.altKey && !isMod && e.key === 'ArrowRight') ||
          (isMod && !e.altKey && !e.shiftKey && e.key === ']')
        ) {
          e.preventDefault();
          handleGoForward();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    commandPaletteOpen,
    handleGoBack,
    handleGoForward,
    isAuthenticated,
    setCommandPaletteOpen,
    setView,
    setZenMode,
    toggleSidebar,
    toggleZenMode,
  ]);

  // Capture ?share=1 Web Clipper / iOS Shortcut links and hydrate initial URL route on mount
  useEffect(() => {
    stashUrlShareFromLocation();
    const preserveShareInbox = new URLSearchParams(window.location.search).has(
      'share_inbox'
    );
    const savedState = getNavHistoryState(window.history.state);
    const parsedFromUrl = parseNavFromSearch(window.location.search);
    const initialEntry = normalizeNavEntry(
      parsedFromUrl ?? savedState?.entry ?? DEFAULT_NAV_ENTRY
    );
    const initialIdx = savedState?.idx ?? 0;
    const initialMaxIdx = savedState
      ? Math.max(initialIdx, readStoredNavMaxIdx())
      : 0;

    applyNavEntry(initialEntry);
    window.history.replaceState(
      { __dnNav: true, idx: initialIdx, entry: initialEntry },
      '',
      buildNavUrl(initialEntry, { preserveShareInbox })
    );

    navIndexRef.current = initialIdx;
    navMaxIndexRef.current = initialMaxIdx;
    writeStoredNavMaxIdx(initialMaxIdx);
    navEntriesRef.current[initialIdx] = initialEntry;
    lastNavKeyRef.current = navEntryKey(initialEntry);
    navReadyRef.current = true;
  }, [applyNavEntry]);

  // Sync browser Back/Forward buttons (and macOS trackpad swipe) with app navigation state
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const saved = getNavHistoryState(e.state);
      const target = normalizeNavEntry(
        saved?.entry ??
          parseNavFromSearch(window.location.search) ??
          DEFAULT_NAV_ENTRY
      );
      const nextIdx =
        saved?.idx !== undefined
          ? saved.idx
          : Math.max(0, navIndexRef.current - 1);

      navIndexRef.current = nextIdx;
      if (nextIdx > navMaxIndexRef.current) {
        navMaxIndexRef.current = nextIdx;
        writeStoredNavMaxIdx(nextIdx);
      }
      navEntriesRef.current[nextIdx] = target;
      lastNavKeyRef.current = navEntryKey(target);

      if (checkIsOsFullView(target.view) || target.noteId === null) {
        setZenMode(false);
      }
      applyNavEntry(target);
      setNavMeta({ idx: nextIdx, maxIdx: navMaxIndexRef.current });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [applyNavEntry, setZenMode]);

  // Push or replace browser history entry whenever in-app navigation changes
  const currentNavEntry = useMemo<NavEntry>(
    () =>
      normalizeNavEntry({
        view: activeView,
        folderId: activeFolderId,
        tagId: activeTagId,
        noteId: selectedNoteId,
      }),
    [activeView, activeFolderId, activeTagId, selectedNoteId]
  );
  const currentNavKey = useMemo(
    () => navEntryKey(currentNavEntry),
    [currentNavEntry]
  );

  useEffect(() => {
    if (!navReadyRef.current || !isAuthenticated) return;
    if (lastNavKeyRef.current === currentNavKey) return;

    const shouldReplace = replaceNextNavRef.current || tourOpenRef.current;
    replaceNextNavRef.current = false;

    if (shouldReplace) {
      const idx = navIndexRef.current;
      navEntriesRef.current[idx] = currentNavEntry;
      lastNavKeyRef.current = currentNavKey;
      window.history.replaceState(
        { __dnNav: true, idx, entry: currentNavEntry },
        '',
        buildNavUrl(currentNavEntry)
      );
      return;
    }

    const nextIdx = navIndexRef.current + 1;
    navIndexRef.current = nextIdx;
    navMaxIndexRef.current = nextIdx;
    navEntriesRef.current = navEntriesRef.current.slice(0, nextIdx);
    navEntriesRef.current[nextIdx] = currentNavEntry;
    writeStoredNavMaxIdx(nextIdx);
    lastNavKeyRef.current = currentNavKey;

    window.history.pushState(
      { __dnNav: true, idx: nextIdx, entry: currentNavEntry },
      '',
      buildNavUrl(currentNavEntry)
    );
    queueMicrotask(() => {
      setNavMeta({
        idx: navIndexRef.current,
        maxIdx: navMaxIndexRef.current,
      });
    });
  }, [currentNavEntry, currentNavKey, isAuthenticated]);

  // Load any pending shared payload (from sessionStorage or IndexedDB) once signed in
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    loadPendingShare()
      .then((payload) => {
        if (!cancelled && payload) {
          setPendingShare(payload);
        }
      })
      .catch(() => {
        // ignore share load errors
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // Auto-launch the guided feature tour once for each first-time user
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (hasCompletedFeatureTour(user.id)) return;
    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, user]);

  const handleStartTour = useCallback(() => {
    setZenMode(false);
    if (sidebarCollapsed) toggleSidebar();
    setTourOpen(true);
  }, [setZenMode, sidebarCollapsed, toggleSidebar]);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    if (user) {
      markFeatureTourCompleted(user.id);
    }
  }, [user]);

  const openReminderNote = useCallback(
    (noteId: number) => {
      setView('all');
      setSelectedNoteId(noteId);
    },
    [setView, setSelectedNoteId]
  );

  const userId = user?.id;
  useEffect(() => {
    if (!isAuthenticated || userId === undefined) return;
    void resumePush(userId);
    if (!('serviceWorker' in navigator)) return;
    // Sent by sw.js when a reminder notification is tapped.
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'OPEN_NOTE') openReminderNote(Number(e.data.noteId));
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [isAuthenticated, userId, openReminderNote]);

  const notesQueryParams = useMemo<GetNotesParams>(() => {
    const params: GetNotesParams = {
      sort: sortBy,
    };
    if (searchQuery.trim()) {
      params.search = searchQuery.trim();
    }
    if (activeView === 'today') params.view = 'today';
    else if (activeView === 'html') params.view = 'html';
    else if (activeView === 'favorites') params.view = 'favorites';
    else if (activeView === 'archived') params.view = 'archived';
    else if (activeView === 'trash') params.view = 'trash';
    else params.view = 'all';

    if (activeView === 'folder' && activeFolderId !== null) {
      params.folderId = activeFolderId;
    }
    if (activeView === 'tag' && activeTagId !== null) {
      params.tagId = activeTagId;
    }
    return params;
  }, [activeView, activeFolderId, activeTagId, searchQuery, sortBy]);

  const isOsFullView = checkIsOsFullView(activeView);

  // Lists start with the newest notes. Scrolling down raises the limit.
  const listKey = JSON.stringify(notesQueryParams);
  const [listLimit, setListLimit] = useState({ key: listKey, limit: LIST_START });
  const limitNow = listLimit.key === listKey ? listLimit.limit : LIST_START;
  const limitRef = useRef(listLimit);
  const [olderStatus, setOlderStatus] = useState<{
    key: string;
    status: 'loading' | 'failed';
  } | null>(null);

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ['notes', notesQueryParams],
    queryFn: async () => {
      const limit =
        limitRef.current.key === listKey ? limitRef.current.limit : LIST_START;
      let fromServer = false;
      const list = await withOfflineCache(`notes:${listKey}`, async () => {
        const live = await notesApi.getNotes({ ...notesQueryParams, limit });
        fromServer = true;
        return live;
      });
      // A saved copy may be shorter, which would look like the end of the list.
      if (!fromServer && limit > LIST_START) throw new Error('Older notes not loaded');
      return list;
    },
    enabled: isAuthenticated && !isOsFullView,
  });

  const olderNotes = olderStatus?.key === listKey ? olderStatus.status : 'idle';
  const hasOlderNotes = olderNotes !== 'idle' || notes.length >= limitNow;

  const handleLoadOlderNotes = async () => {
    if (olderNotes === 'loading') return;
    const limit =
      olderNotes === 'failed' ? limitNow : Math.max(limitNow, notes.length) * 2;
    limitRef.current = { key: listKey, limit };
    setListLimit(limitRef.current);
    setOlderStatus({ key: listKey, status: 'loading' });
    let failed = false;
    try {
      await queryClient.refetchQueries(
        { queryKey: ['notes', notesQueryParams], exact: true },
        { throwOnError: true }
      );
    } catch (err) {
      failed = !(err instanceof CancelledError);
    }
    setOlderStatus((now) =>
      now?.key !== listKey ? now : failed ? { key: listKey, status: 'failed' } : null
    );
  };

  // Also fetch recent active notes (including HTML files) for Command Palette & Hub
  const { data: newestNotes = NO_NOTES } = useQuery({
    queryKey: ['notes', 'palette'],
    queryFn: () =>
      withOfflineCache('notes:palette', () =>
        notesApi.getNotes({ view: 'all', includeHtml: true, limit: LIST_START })
      ),
    enabled: isAuthenticated,
  });

  // The rest, so links, search and the graph know every note. Saving a note does
  // not download these again: an edited note is among the newest.
  const { data: everyNote = NO_NOTES } = useQuery({
    queryKey: EVERY_NOTE_KEY,
    queryFn: () =>
      withOfflineCache('notes:every', () =>
        notesApi.getNotes({ view: 'all', includeHtml: true, limit: ALL_NOTES })
      ),
    enabled: isAuthenticated && newestNotes.length >= LIST_START,
  });

  const allActiveNotes = useMemo(
    () => joinOlder(newestNotes, everyNote),
    [newestNotes, everyNote]
  );

  const recentRegularNotes = useMemo(
    () => allActiveNotes.filter((n) => !isHtmlDocument(n.content)),
    [allActiveNotes]
  );

  const recentHtmlNotes = useMemo(
    () => allActiveNotes.filter((n) => isHtmlDocument(n.content)),
    [allActiveNotes]
  );

  const { data: stats } = useQuery({
    queryKey: ['notes', 'stats'],
    queryFn: () => withOfflineCache('notes:stats', () => notesApi.getStats()),
    enabled: isAuthenticated,
  });

  const { data: folders = [] } = useQuery({
    queryKey: ['folders'],
    queryFn: () => withOfflineCache('folders', () => foldersApi.getFolders()),
    enabled: isAuthenticated,
  });

  const { data: tags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: () => withOfflineCache('tags', () => tagsApi.getTags()),
    enabled: isAuthenticated,
  });

  const selectedNoteInList = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const needsFullFetch = Boolean(
    selectedNoteId !== null &&
      selectedNoteId > 0 &&
      (!selectedNoteInList || isChunkedContent(selectedNoteInList.content))
  );

  const { data: fetchedSelectedNote, isFetching: fetchingFullNote } = useQuery({
    queryKey: ['note', selectedNoteId],
    queryFn: () =>
      withOfflineCache(`note:${selectedNoteId}`, () =>
        notesApi.getNoteById(selectedNoteId!)
      ),
    enabled: isAuthenticated && needsFullFetch,
  });

  const selectedNote: Note | null = useMemo(() => {
    const hasFetched = Boolean(
      fetchedSelectedNote && fetchedSelectedNote.id === selectedNoteId
    );
    if (!selectedNoteInList) {
      return hasFetched ? fetchedSelectedNote! : null;
    }
    if (hasFetched && fetchedSelectedNote) {
      if (isChunkedContent(selectedNoteInList.content)) {
        return fetchedSelectedNote;
      }
      if (fetchedSelectedNote.updatedAt > selectedNoteInList.updatedAt) {
        return fetchedSelectedNote;
      }
    }
    return selectedNoteInList;
  }, [fetchedSelectedNote, selectedNoteId, selectedNoteInList]);

  // Keep document.title synced so browser Back/Forward history dropdown shows readable page names
  useEffect(() => {
    if (!isAuthenticated) {
      document.title = 'Daily Notes — All-in-One Daily Work OS';
      return;
    }
    if (selectedNote && !isOsFullView) {
      document.title = `${selectedNote.title || 'Untitled Note'} — Daily Notes`;
      return;
    }
    if (activeView === 'folder') {
      if (activeFolderId === 'unfiled') {
        document.title = 'Unfiled — Daily Notes';
      } else {
        const folder = folders.find((f) => f.id === activeFolderId);
        document.title = `${folder ? folder.name : 'Notebook'} — Daily Notes`;
      }
      return;
    }
    if (activeView === 'tag') {
      const tag = tags.find((t) => t.id === activeTagId);
      document.title = `${tag ? `#${tag.name}` : 'Tag'} — Daily Notes`;
      return;
    }
    document.title = `${getViewLabel(activeView)} — Daily Notes`;
  }, [
    isAuthenticated,
    selectedNote,
    isOsFullView,
    activeView,
    activeFolderId,
    activeTagId,
    folders,
    tags,
  ]);

  /** After saving a note: refresh the lists and update our copy of that note. */
  const refreshAfterSave = useCallback(async (saved: Note) => {
    queryClient.setQueryData<Note[]>(EVERY_NOTE_KEY, (old) => {
      if (!old) return old;
      const others = old.filter((n) => n.id !== saved.id);
      return saved.isArchived || saved.isTrashed ? others : [saved, ...others];
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notes'] }),
      queryClient.invalidateQueries({ queryKey: ['folders'] }),
      queryClient.invalidateQueries({ queryKey: ['tags'] }),
    ]);
  }, [queryClient]);

  const invalidateWorkspace = useCallback(async () => {
    void queryClient.invalidateQueries({ queryKey: EVERY_NOTE_KEY });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notes'] }),
      queryClient.invalidateQueries({ queryKey: ['folders'] }),
      queryClient.invalidateQueries({ queryKey: ['tags'] }),
    ]);
  }, [queryClient]);

  useReminderPoller(isAuthenticated, openReminderNote, invalidateWorkspace);

  const syncOfflineChanges = useCallback(async () => {
    if (syncingRef.current || !isAuthenticated || !navigator.onLine) return;
    syncingRef.current = true;
    setSyncingOffline(true);
    try {
      let keptOther = false;
      const result = await flushOfflineQueue({
        createNote: (payload) => notesApi.createNote(payload),
        updateNote: async (id, payload, base) => {
          const { title, content, checklistItems, ...rest } = payload;
          const outcome = await saveWithMerge(
            id,
            {
              ...(title !== undefined && { title }),
              ...(content !== undefined && { content }),
              ...(checklistItems && { checklistItems: plainChecklist(checklistItems) }),
            },
            base,
            (noteId, data) => notesApi.updateNote(noteId, { ...rest, ...data })
          );
          if (outcome.overlap) keptOther = true;
          return outcome.base;
        },
        saveWorkspaceModule: (key, data) => workspaceApi.saveModule(key, data),
      });
      if (result.createdIdMap.size > 0 && selectedNoteId !== null) {
        const mappedId = result.createdIdMap.get(selectedNoteId);
        if (mappedId !== undefined) {
          replaceNextNavRef.current = true;
          setSelectedNoteId(mappedId);
        }
      }
      if (result.refusal) {
        toast.error(`A change could not be saved: ${result.refusal}`, {
          id: 'offline-refused',
          duration: 8000,
        });
      }
      if (keptOther) toast(OTHER_DEVICE_MESSAGE, { duration: 8000 });
      if (result.syncedCount > 0) {
        await invalidateWorkspace();
        await queryClient.invalidateQueries({ queryKey: ['workspace'] });
        toast.success(
          result.syncedCount === 1
            ? 'Synced 1 offline change'
            : `Synced ${result.syncedCount} offline changes`
        );
      }
    } finally {
      syncingRef.current = false;
      setSyncingOffline(false);
    }
  }, [invalidateWorkspace, isAuthenticated, queryClient, selectedNoteId, setSelectedNoteId]);

  useEffect(() => {
    if (isAuthenticated && isOnline && pendingCount > 0) {
      void syncOfflineChanges();
    }
  }, [isAuthenticated, isOnline, pendingCount, syncOfflineChanges]);

  // Changes can also be waiting because the server had a problem, so keep trying.
  useEffect(() => {
    if (!isAuthenticated || !isOnline || pendingCount === 0) return;
    const timer = window.setInterval(() => void syncOfflineChanges(), 20_000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, isOnline, pendingCount, syncOfflineChanges]);

  // "Today" starts again at midnight, even if the app stays open.
  useEffect(() => {
    if (!isAuthenticated) return;
    let day = toLocalDateKey(new Date());
    const check = () => {
      const now = toLocalDateKey(new Date());
      if (now === day) return;
      day = now;
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
    };
    const timer = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [isAuthenticated, queryClient]);

  // Ask before closing the page while some changes exist only here.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (noteSaver.hasUnsaved() || wouldLoseModules()) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const handleCreateNote = async (
    template?: NoteTemplate,
    customDateIso?: string,
    opts?: { replaceHistory?: boolean }
  ) => {
    const payload: CreateNotePayload = {
      title: template?.title ?? 'Untitled Note',
      content: template?.content ?? '',
      icon: template?.icon ?? null,
      noteDate: customDateIso ?? new Date().toISOString(),
      folderId:
        activeView === 'folder' && typeof activeFolderId === 'number'
          ? activeFolderId
          : null,
      isFavorite: activeView === 'favorites',
      tagIds:
        activeView === 'tag' && activeTagId !== null ? [activeTagId] : [],
      checklistItems: template?.checklistItems ?? [],
    };

    const createOfflineDraft = async () => {
      const tempId = -Date.now();
      const nowIso = new Date().toISOString();
      const folderObj =
        typeof payload.folderId === 'number'
          ? folders.find((f) => f.id === payload.folderId) ?? null
          : null;
      const offlineNote: Note = {
        id: tempId,
        title: payload.title ?? 'Untitled Note',
        content: payload.content ?? '',
        createdAt: nowIso,
        updatedAt: nowIso,
        noteDate: payload.noteDate ?? nowIso,
        userId: user?.id ?? 0,
        folderId: payload.folderId ?? null,
        isPinned: false,
        isFavorite: Boolean(payload.isFavorite),
        isArchived: false,
        isTrashed: false,
        trashedAt: null,
        icon: payload.icon ?? null,
        coverColor: null,
        folder: folderObj,
        tags: [],
        reminders: [],
        checklistItems: payload.checklistItems ?? [],
      };
      await enqueueOfflineCreateNote(tempId, payload);
      queryClient.setQueryData<Note[]>(['notes', notesQueryParams], (old) => [
        offlineNote,
        ...(old ?? []),
      ]);
      queryClient.setQueryData<Note[]>(['notes', 'palette'], (old) => [
        offlineNote,
        ...(old ?? []),
      ]);
      queryClient.setQueryData<Note>(['note', tempId], offlineNote);
      if (
        isOsFullView ||
        activeView === 'html' ||
        activeView === 'archived' ||
        activeView === 'trash'
      ) {
        setView('all');
      }
      if (opts?.replaceHistory) replaceNextNavRef.current = true;
      setSelectedNoteId(tempId);
      toast('Saved offline — will sync when online');
    };

    if (!navigator.onLine) {
      await createOfflineDraft();
      return;
    }

    try {
      const created = await notesApi.createNote(payload);

      queryClient.setQueryData<Note>(['note', created.id], created);
      queryClient.setQueryData<Note[]>(['notes', notesQueryParams], (old) =>
        old ? [created, ...old.filter((n) => n.id !== created.id)] : [created]
      );
      queryClient.setQueryData<Note[]>(['notes', 'palette'], (old) =>
        old ? [created, ...old.filter((n) => n.id !== created.id)] : [created]
      );
      void offlineCacheSet(`note:${created.id}`, created);

      if (
        isOsFullView ||
        activeView === 'html' ||
        activeView === 'archived' ||
        activeView === 'trash'
      ) {
        setView('all');
      }
      if (activeView === 'html') {
        setView('all');
      }
      if (opts?.replaceHistory) replaceNextNavRef.current = true;
      setSelectedNoteId(created.id);
      await invalidateWorkspace();
      toast.success('Note created');
    } catch (err) {
      if (isNetworkError(err)) {
        await createOfflineDraft();
        return;
      }
      toast.error('Failed to create note');
    }
  };

  // Auto-create today's Daily Journal once per day when opening an empty "Today" view
  useEffect(() => {
    if (
      !isAuthenticated ||
      !user ||
      activeView !== 'today' ||
      notesLoading ||
      searchQuery.trim() ||
      notes.length > 0
    ) {
      return;
    }
    const todayKey = toLocalDateKey(new Date());
    if (hasAutoCreatedToday(user.id, todayKey) || autoCreatingTodayRef.current) {
      return;
    }

    autoCreatingTodayRef.current = true;
    markAutoCreatedToday(user.id, todayKey);
    const tpl = buildDailyJournalTemplate();
    void handleCreateNote(tpl, undefined, { replaceHistory: true }).finally(() => {
      autoCreatingTodayRef.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, user, activeView, notesLoading, notes.length, searchQuery]);

  const applyOptimisticNoteUpdate = useCallback(
    (id: number, data: UpdateNotePayload) => {
      const nowIso = new Date().toISOString();
      const patchNote = (n: Note): Note =>
        n.id !== id
          ? n
          : {
              ...n,
              ...(data.title !== undefined ? { title: data.title } : {}),
              ...(data.content !== undefined ? { content: data.content } : {}),
              ...(data.noteDate !== undefined ? { noteDate: data.noteDate } : {}),
              ...(data.folderId !== undefined ? { folderId: data.folderId } : {}),
              ...(data.icon !== undefined ? { icon: data.icon } : {}),
              ...(data.coverColor !== undefined
                ? { coverColor: data.coverColor }
                : {}),
              ...(data.isPinned !== undefined ? { isPinned: data.isPinned } : {}),
              ...(data.isFavorite !== undefined
                ? { isFavorite: data.isFavorite }
                : {}),
              ...(data.isArchived !== undefined
                ? { isArchived: data.isArchived }
                : {}),
              ...(data.checklistItems !== undefined
                ? { checklistItems: data.checklistItems }
                : {}),
              updatedAt: nowIso,
            };

      queryClient.setQueryData<Note | undefined>(['note', id], (old) =>
        old ? patchNote(old) : old
      );
      queryClient.setQueriesData({ queryKey: ['notes'] }, (old: unknown) =>
        Array.isArray(old) ? old.map((item) => patchNote(item as Note)) : old
      );
      queryClient.setQueryData<Note[]>(EVERY_NOTE_KEY, (old) => old?.map(patchNote));
    },
    [queryClient]
  );

  const handleUpdateNote = async (
    id: number,
    data: UpdateNotePayload,
    base?: NoteVersionBase
  ): Promise<Note | null> => {
    const saveLater = async () => {
      await enqueueOfflineUpdateNote(id, data, base);
      applyOptimisticNoteUpdate(id, data);
      return null;
    };
    // Edits already waiting must be sent first, so this one joins them.
    if (!navigator.onLine || id < 0 || (await hasQueuedNoteUpdate(id))) {
      return saveLater();
    }

    try {
      const updated = await notesApi.updateNote(id, data);
      queryClient.setQueryData<Note>(['note', id], updated);
      queryClient.setQueriesData({ queryKey: ['notes'] }, (old: unknown) =>
        Array.isArray(old)
          ? old.map((item) => ((item as Note).id === id ? updated : item))
          : old
      );
      void offlineCacheSet(`note:${id}`, updated);
      void refreshAfterSave(updated);
      return updated;
    } catch (err) {
      if (getConflict(err)) throw err;
      if (canRetryLater(err)) return saveLater();
      const reason = (err as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(reason ? `Not saved: ${reason}` : 'Failed to save changes', {
        id: 'note-save-failed',
        duration: 6000,
      });
      throw new Error('Failed to update note', { cause: err });
    }
  };

  const handleNoteSynced = useCallback(
    (updated: Note) => {
      queryClient.setQueryData<Note>(['note', updated.id], updated);
      queryClient.setQueriesData({ queryKey: ['notes'] }, (old: unknown) =>
        Array.isArray(old)
          ? old.map((item) => ((item as Note).id === updated.id ? updated : item))
          : old
      );
      void offlineCacheSet(`note:${updated.id}`, updated);
      void refreshAfterSave(updated);
    },
    [queryClient, refreshAfterSave]
  );

  const handleDuplicateNote = async (id: number) => {
    try {
      const copy = await notesApi.duplicateNote(id);
      setSelectedNoteId(copy.id);
      await invalidateWorkspace();
      toast.success('Note duplicated');
    } catch {
      toast.error('Failed to duplicate note');
    }
  };

  const handleTrashNote = async (note: Note) => {
    try {
      await notesApi.trashNote(note.id);
      if (selectedNoteId === note.id) {
        replaceNextNavRef.current = true;
        setSelectedNoteId(null);
      }
      await invalidateWorkspace();
      toast.success('Moved to Trash');
    } catch {
      toast.error('Failed to move note to trash');
    }
  };

  const handleRestoreNote = async (note: Note) => {
    try {
      await notesApi.restoreNote(note.id);
      await invalidateWorkspace();
      toast.success('Note restored');
    } catch {
      toast.error('Failed to restore note');
    }
  };

  const handleDeletePermanently = async (note: Note) => {
    if (!window.confirm(`Permanently delete "${note.title}"? This cannot be undone.`)) {
      return;
    }
    try {
      await notesApi.deleteNotePermanently(note.id);
      if (selectedNoteId === note.id) {
        replaceNextNavRef.current = true;
        setSelectedNoteId(null);
      }
      await invalidateWorkspace();
      toast.success('Deleted permanently');
    } catch {
      toast.error('Failed to delete note');
    }
  };

  const handleEmptyTrash = async () => {
    if (!window.confirm('Permanently delete all notes in Trash? This cannot be undone.')) {
      return;
    }
    try {
      const res = await notesApi.emptyTrash();
      replaceNextNavRef.current = true;
      setSelectedNoteId(null);
      await invalidateWorkspace();
      toast.success(`Deleted ${res.deletedCount} trashed notes`);
    } catch {
      toast.error('Failed to empty trash');
    }
  };

  const handleCreateFolder = async (data: {
    name: string;
    icon: string;
    color: string;
  }): Promise<Folder> => {
    const folder = await foldersApi.createFolder(data);
    await queryClient.invalidateQueries({ queryKey: ['folders'] });
    toast.success('Notebook created');
    return folder;
  };

  const handleCreateFolderAndNavigate = async (data: {
    name: string;
    icon: string;
    color: string;
  }) => {
    try {
      const folder = await handleCreateFolder(data);
      setView('folder', { folderId: folder.id });
    } catch {
      toast.error('Notebook name already exists or invalid');
    }
  };

  const handleConvertHtmlToNote = async (
    title: string,
    markdown: string,
    folderId: number | null
  ) => {
    try {
      const created = await notesApi.createNote({
        title,
        content: markdown,
        icon: '📝',
        folderId,
        noteDate: new Date().toISOString(),
      });
      if (activeView === 'html') {
        setView('all');
      }
      setSelectedNoteId(created.id);
      setEditorMode('visual');
      await invalidateWorkspace();
      toast.success('Created editable note copy');
    } catch {
      toast.error('Failed to convert HTML to note');
    }
  };

  const handleDeleteFolder = async (id: number) => {
    if (!window.confirm('Delete this notebook? Notes inside will become Unfiled.')) {
      return;
    }
    try {
      await foldersApi.deleteFolder(id);
      if (activeView === 'folder' && activeFolderId === id) {
        setView('all');
      }
      await invalidateWorkspace();
      toast.success('Notebook deleted');
    } catch {
      toast.error('Failed to delete notebook');
    }
  };

  const handleCreateTag = async (name: string, color = '#6366f1'): Promise<Tag> => {
    const tag = await tagsApi.createTag(name, color);
    await queryClient.invalidateQueries({ queryKey: ['tags'] });
    toast.success(`Tag #${tag.name} created`);
    return tag;
  };

  const handleDeleteTag = async (id: number) => {
    if (!window.confirm('Delete this tag? It will be removed from every note that has it.')) {
      return;
    }
    try {
      await tagsApi.deleteTag(id);
      if (activeView === 'tag' && activeTagId === id) {
        setView('all');
      }
      await invalidateWorkspace();
      toast.success('Tag deleted');
    } catch {
      toast.error('Failed to delete tag');
    }
  };

  const handleCreateReminder = async (
    noteId: number,
    remindAt: string,
    message: string,
    repeat: ReminderRepeat | null
  ) => {
    try {
      await remindersApi.createReminder({ noteId, remindAt, message, repeat });
      await invalidateWorkspace();
      toast.success('Reminder scheduled');
    } catch {
      toast.error('Failed to create reminder');
    }
  };

  const handleDeleteReminder = async (id: number) => {
    try {
      await remindersApi.deleteReminder(id);
      await invalidateWorkspace();
      toast.success('Reminder removed');
    } catch {
      toast.error('Failed to delete reminder');
    }
  };

  const handleSaveToolToNote = async (
    title: string,
    content: string,
    icon = '✨'
  ) => {
    try {
      const created = await notesApi.createNote({
        title: title.slice(0, 200) || 'Saved Note',
        content,
        icon,
        noteDate: new Date().toISOString(),
      });
      await invalidateWorkspace();
      setView(isHtmlDocument(content) ? 'html' : 'all');
      setSelectedNoteId(created.id);
      toast.success(
        isHtmlDocument(content) ? 'Saved to HTML Files!' : 'Saved to Notes!'
      );
    } catch {
      toast.error('Failed to save to note');
    }
  };

  const todayRegularNotes = useMemo(() => {
    const todayKey = toLocalDateKey(new Date());
    return recentRegularNotes.filter(
      (n) => toLocalDateKey(new Date(n.noteDate)) === todayKey
    );
  }, [recentRegularNotes]);

  const handleCreateNoteFromShare = async (data: {
    title: string;
    content: string;
    folderId: number | null;
    icon?: string;
    isHtml?: boolean;
  }) => {
    const created = await notesApi.createNote({
      title: data.title.slice(0, 200) || 'Shared Clip',
      content: data.content,
      folderId: data.folderId,
      icon: data.icon ?? (data.isHtml ? '🌐' : '📲'),
      noteDate: new Date().toISOString(),
    });
    await invalidateWorkspace();
    setView(data.isHtml ? 'html' : 'all');
    setSelectedNoteId(created.id);
    toast.success(
      data.isHtml ? 'Saved to HTML Library!' : 'Saved shared note!'
    );
  };

  const handleAppendToTodayJournal = async (markdownChunk: string) => {
    const existing = todayRegularNotes[0];
    if (existing) {
      const nextContent = `${existing.content ? `${existing.content}\n\n` : ''}${markdownChunk}`;
      await handleUpdateNote(existing.id, { content: nextContent });
      setView('today');
      setSelectedNoteId(existing.id);
      toast.success("Appended to Today's Journal!");
      return;
    }

    const tpl = buildDailyJournalTemplate();
    const created = await notesApi.createNote({
      title: tpl.title,
      content: `${tpl.content}\n\n${markdownChunk}`,
      icon: tpl.icon,
      noteDate: new Date().toISOString(),
    });
    await invalidateWorkspace();
    setView('today');
    setSelectedNoteId(created.id);
    toast.success("Created Today's Journal with shared clip!");
  };

  const handleOpenOrCreateWikiLink = async (rawTitle: string) => {
    const targetTitle = rawTitle.trim();
    if (!targetTitle) return;
    const targetLower = targetTitle.toLowerCase();
    const isTarget = (n: Note) => n.title.trim().toLowerCase() === targetLower;
    let existing = allActiveNotes.find(isTarget) ?? notes.find(isTarget);
    if (!existing && navigator.onLine) {
      // Ask the server too, so a link never makes a second copy of a note.
      const found = await notesApi
        .getNotes({ view: 'all', includeHtml: true, search: targetTitle, limit: ALL_NOTES })
        .catch(() => null);
      if (!found) {
        toast.error('Could not look up that note. Please try again.');
        return;
      }
      existing = found.find(isTarget);
    }

    if (existing) {
      const targetIsHtml = isHtmlDocument(existing.content);
      if (targetIsHtml) {
        if (isOsFullView || activeView === 'all' || activeView === 'today') {
          setView('html');
        }
      } else if (isOsFullView || activeView === 'html') {
        setView('all');
      }
      setSelectedNoteId(existing.id);
      return;
    }

    try {
      const created = await notesApi.createNote({
        title: targetTitle,
        content: `# ${targetTitle}\n\n`,
        noteDate: new Date().toISOString(),
      });
      if (isOsFullView || activeView === 'html') {
        setView('all');
      }
      if (activeView === 'html') {
        setView('all');
      }
      setSelectedNoteId(created.id);
      await invalidateWorkspace();
      toast.success(`Created linked note "${targetTitle}"`);
    } catch {
      toast.error('Failed to open linked note');
    }
  };

  const handleToggleSplit = useCallback(() => {
    setSplitOpen((prev) => {
      const next = !prev;
      if (next && (splitNoteId === null || splitNoteId === selectedNoteId)) {
        const candidate =
          allActiveNotes.find((n) => n.id !== selectedNoteId) ??
          notes.find((n) => n.id !== selectedNoteId) ??
          null;
        setSplitNoteId(candidate ? candidate.id : null);
      }
      return next;
    });
  }, [allActiveNotes, notes, selectedNoteId, splitNoteId]);

  const handleSwapSplitPanes = useCallback(() => {
    if (selectedNoteId === null || splitNoteId === null) return;
    const prevMain = selectedNoteId;
    const prevSplit = splitNoteId;
    setSelectedNoteId(prevSplit);
    setSplitNoteId(prevMain);
  }, [selectedNoteId, splitNoteId, setSelectedNoteId]);

  const handleOpenSplitNote = useCallback(
    (note: Note) => {
      setSplitNoteId(note.id);
      setSplitOpen(true);
      const nextMainId =
        selectedNoteId === null
          ? (allActiveNotes.find((n) => n.id !== note.id)?.id ?? note.id)
          : selectedNoteId;
      if (isOsFullView) {
        const mainNote = allActiveNotes.find((n) => n.id === selectedNoteId);
        setView(mainNote && isHtmlDocument(mainNote.content) ? 'html' : 'all');
      }
      if (selectedNoteId === null) {
        setSelectedNoteId(nextMainId);
      }
    },
    [allActiveNotes, isOsFullView, selectedNoteId, setSelectedNoteId, setView]
  );

  const handleBackMobile = useCallback(() => {
    const prevEntry =
      navIndexRef.current > 0
        ? navEntriesRef.current[navIndexRef.current - 1]
        : null;
    if (
      prevEntry &&
      prevEntry.view === activeView &&
      prevEntry.folderId === activeFolderId &&
      prevEntry.tagId === activeTagId &&
      prevEntry.noteId === null
    ) {
      window.history.back();
      return;
    }
    setSelectedNoteId(null);
  }, [activeFolderId, activeTagId, activeView, setSelectedNoteId]);

  const handleLogout = async () => {
    // Send what is still waiting, but do not hold up signing out for long.
    if (hasUnsavedModules() || pendingCount > 0) {
      await Promise.race([
        Promise.all([flushModules(), syncOfflineChanges()]),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    }
    if (
      (noteSaver.hasUnsaved() ||
        hasUnsavedModules() ||
        (await getOfflineQueueCount()) > 0) &&
      !window.confirm(
        'Some changes are not saved to your account yet and will be lost. Sign out anyway?'
      )
    ) {
      return;
    }
    // Before the login is removed, because the API needs it. Do not wait long.
    await Promise.race([
      turnOffPush().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
    signOut();
  };

  const signOut = () => {
    // The next person on this browser must not see anything from this account.
    forgetModules();
    setModuleUser(null, queryClient);
    noteSaver.clear();
    clearRecentKeywords();
    clearDriveToken();
    saveDriveMeta(null);
    localStorage.removeItem('authToken');
    setAuthToken(null);
    setUser(null);
    applyNavEntry(DEFAULT_NAV_ENTRY);
    navIndexRef.current = 0;
    navMaxIndexRef.current = 0;
    writeStoredNavMaxIdx(0);
    navEntriesRef.current = [DEFAULT_NAV_ENTRY];
    lastNavKeyRef.current = navEntryKey(DEFAULT_NAV_ENTRY);
    window.history.replaceState(
      { __dnNav: true, idx: 0, entry: DEFAULT_NAV_ENTRY },
      '',
      '/'
    );
    setNavMeta({ idx: 0, maxIdx: 0 });
    setSplitOpen(false);
    setSplitNoteId(null);
    setTourOpen(false);
    setZenMode(false);
    setHighlightKeyword('');
    resetUploadStatusCache();
    queryClient.clear();
    void clearAllOfflineData();
  };

  if (verifyingAuth) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#f7f8fa] dark:bg-[#0f1117] text-xs text-zinc-500">
        Loading workspace...
      </div>
    );
  }

  if (!authToken || !user) {
    return (
      <Suspense fallback={<LazyViewFallback fullScreen />}>
        <Login
          onLogin={(token, loggedInUser) => {
            void claimOfflineData(loggedInUser).then((samePerson) => {
              if (!samePerson) noteSaver.clear();
              setModuleUser(loggedInUser.id, queryClient);
              setAuthToken(token);
              setUser(loggedInUser);
            });
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="app-frame w-screen overflow-hidden flex bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 relative">
      {!zenMode && (
        <Sidebar
          user={user}
          stats={stats}
          folders={folders}
          tags={tags}
          onCreateNote={(tpl) => void handleCreateNote(tpl)}
          onCreateFolder={handleCreateFolderAndNavigate}
          onDeleteFolder={handleDeleteFolder}
          onCreateTag={async (name, color) => {
            await handleCreateTag(name, color);
          }}
          onDeleteTag={handleDeleteTag}
          onOpenImportHtml={() => setImportHtmlOpen(true)}
          onOpenTemplateGallery={() => setTemplateGalleryOpen(true)}
          onOpenAppearance={() => setAppearanceOpen(true)}
          onStartTour={handleStartTour}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={() => void handleLogout()}
          isOnline={isOnline}
          pendingSyncCount={pendingCount}
          canInstallApp={canInstallPrompt}
          isIosInstallable={isIosInstallable}
          onInstallApp={() => {
            void triggerInstall().then((outcome) => {
              if (outcome === 'accepted') {
                toast.success('Daily Notes installed!');
              }
            });
          }}
        />
      )}

      <div
        className="flex-1 min-w-0 h-full flex flex-col overflow-hidden"
      >
        {!zenMode && (
          <NavigationBar
            activeView={activeView}
            activeFolderId={activeFolderId}
            activeTagId={activeTagId}
            selectedNote={selectedNote}
            folders={folders}
            tags={tags}
            canGoBack={navMeta.idx > 0}
            canGoForward={navMeta.idx < navMeta.maxIdx}
            onGoBack={handleGoBack}
            onGoForward={handleGoForward}
            onGoHome={() => setView('hub')}
            onGoToViewList={() => setSelectedNoteId(null)}
          />
        )}
        {moduleProblem && (
          <div
            role="alert"
            className="px-4 py-2 text-xs bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-b border-rose-200 dark:border-rose-900/60"
          >
            Your latest changes are not saved to your account yet. {moduleProblem}
          </div>
        )}
        {(!isOnline || pendingCount > 0) && (
          <div
            className={`px-4 py-1.5 text-[11px] font-medium flex items-center justify-between gap-2 shrink-0 border-b ${
              !isOnline
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-200/80 dark:border-amber-900/60'
                : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200 border-indigo-200/80 dark:border-indigo-900/60'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <WifiOffIcon size={13} />
              {!isOnline
                ? `Offline mode — cached notes stay readable and edits queue locally${pendingCount > 0 ? ` (${pendingCount} pending)` : ''}.`
                : syncingOffline
                  ? `Back online — syncing ${pendingCount} queued change${pendingCount === 1 ? '' : 's'}...`
                  : `${pendingCount} offline change${pendingCount === 1 ? '' : 's'} ready to sync.`}
            </span>
            {isOnline && pendingCount > 0 && !syncingOffline && (
              <button
                type="button"
                onClick={() => void syncOfflineChanges()}
                className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-semibold shrink-0"
              >
                Sync Now
              </button>
            )}
          </div>
        )}
        <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
        <ChunkErrorBoundary>
          <Suspense fallback={<LazyViewFallback />}>
      {activeView === 'hub' && !zenMode ? (
        <CommandHubView
          user={user}
          stats={stats}
          recentNotes={recentRegularNotes}
          recentHtmlFiles={recentHtmlNotes}
          onOpenNote={(note) => {
            setView(isHtmlDocument(note.content) ? 'html' : 'all');
            setSelectedNoteId(note.id);
          }}
          onCreateNote={() => void handleCreateNote()}
          onOpenTodayJournal={() => setView('today')}
          onOpenImportHtml={() => setImportHtmlOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onStartTour={handleStartTour}
          onLogout={() => void handleLogout()}
          onSaveToNote={handleSaveToolToNote}
        />
      ) : activeView === 'search' && !zenMode ? (
        <KeywordSearchView
          notes={allActiveNotes}
          folders={folders}
          tags={tags}
          onOpenNote={(note, kw) => {
            setHighlightKeyword(kw);
            setView(
              isHtmlDocument(note.content)
                ? 'html'
                : note.isArchived
                  ? 'archived'
                  : 'all'
            );
            setSelectedNoteId(note.id);
          }}
          onOpenSplitNote={handleOpenSplitNote}
        />
      ) : activeView === 'files' && !zenMode ? (
        <FilesVaultView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'board' && !zenMode ? (
        <TaskBoardView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'canvas' && !zenMode ? (
        <CanvasStudioView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'graph' && !zenMode ? (
        <KnowledgeGraphView
          notes={allActiveNotes}
          folders={folders}
          tags={tags}
          onOpenNote={(note) => {
            setView(isHtmlDocument(note.content) ? 'html' : 'all');
            setSelectedNoteId(note.id);
          }}
          onOpenSplitNote={handleOpenSplitNote}
        />
      ) : activeView === 'study' && !zenMode ? (
        <StudyHubView
          notes={allActiveNotes}
          onSaveToNote={handleSaveToolToNote}
        />
      ) : activeView === 'vault' && !zenMode ? (
        <VaultView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'finance' && !zenMode ? (
        <FinanceView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'toolkit' && !zenMode ? (
        <WorkToolkitView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'calendar' && !zenMode ? (
        <CalendarView
          onOpenNote={(note) => {
            setView(isHtmlDocument(note.content) ? 'html' : 'all');
            setSelectedNoteId(note.id);
          }}
          onCreateNoteForDate={(dateIso) => void handleCreateNote(undefined, dateIso)}
        />
      ) : activeView === 'insights' && !zenMode ? (
        <InsightsView
          folders={folders}
          tags={tags}
          onSaveToNote={handleSaveToolToNote}
          onOpenNote={(note) => {
            setView(isHtmlDocument(note.content) ? 'html' : 'all');
            setSelectedNoteId(note.id);
          }}
        />
      ) : (
        <div className="flex-1 min-w-0 h-full flex overflow-hidden">
          {!zenMode && (
            <div
              className={`${
                selectedNoteId ? 'hidden md:flex' : 'flex'
              } ${splitOpen ? 'lg:hidden' : ''} w-full md:w-auto h-full shrink-0`}
            >
              <NoteListPane
                notes={notes}
                allNotes={allActiveNotes}
                folders={folders}
                tags={tags}
                loading={notesLoading}
                hasOlder={hasOlderNotes}
                olderStatus={olderNotes}
                onLoadOlder={() => void handleLoadOlderNotes()}
                onSelectNote={(id) => setSelectedNoteId(id)}
                onCreateNote={() => void handleCreateNote()}
                onCreateTodayJournal={() =>
                  void handleCreateNote(buildDailyJournalTemplate())
                }
                onOpenImportHtml={() => setImportHtmlOpen(true)}
                onTogglePin={(note) =>
                  void handleUpdateNote(note.id, { isPinned: !note.isPinned })
                }
                onToggleFavorite={(note) =>
                  void handleUpdateNote(note.id, { isFavorite: !note.isFavorite })
                }
                onToggleArchive={(note) =>
                  void handleUpdateNote(note.id, { isArchived: !note.isArchived })
                }
                onTrashNote={(note) => void handleTrashNote(note)}
                onRestoreNote={(note) => void handleRestoreNote(note)}
                onDeletePermanently={(note) => void handleDeletePermanently(note)}
                onEmptyTrash={() => void handleEmptyTrash()}
              />
            </div>
          )}

          <div
            className={`${
              selectedNoteId || zenMode ? 'flex' : 'hidden md:flex'
            } ${splitOpen && !zenMode ? 'flex-1 lg:w-1/2 lg:flex-none' : 'flex-1'} min-w-0 h-full`}
          >
            <NoteEditorPane
              note={selectedNote}
              userId={user?.id}
              loadingFullNote={Boolean(
                selectedNote &&
                  isChunkedContent(selectedNote.content) &&
                  fetchingFullNote
              )}
              allNotes={allActiveNotes}
              folders={folders}
              tags={tags}
              onUpdateNote={handleUpdateNote}
              onNoteSynced={handleNoteSynced}
              onDuplicateNote={handleDuplicateNote}
              onTrashNote={handleTrashNote}
              onRestoreNote={handleRestoreNote}
              onDeletePermanently={handleDeletePermanently}
              onCreateTag={handleCreateTag}
              onCreateReminder={handleCreateReminder}
              onDeleteReminder={handleDeleteReminder}
              onCreateNote={(tpl) => void handleCreateNote(tpl)}
              onOpenOrCreateWikiLink={(t) => void handleOpenOrCreateWikiLink(t)}
              onConvertHtmlToNote={handleConvertHtmlToNote}
              onBackMobile={handleBackMobile}
              splitOpen={splitOpen}
              onToggleSplit={handleToggleSplit}
              onOpenAppearance={() => setAppearanceOpen(true)}
            />
          </div>

          {splitOpen && !zenMode && (
            <div className="hidden lg:flex w-1/2 min-w-0 h-full">
              <SplitReferencePane
                splitNoteId={splitNoteId}
                allNotes={allActiveNotes}
                onSelectSplitNote={(id) => setSplitNoteId(id)}
                onSwapWithMain={handleSwapSplitPanes}
                onOpenAsMain={(note) => {
                  setView(isHtmlDocument(note.content) ? 'html' : 'all');
                  setSelectedNoteId(note.id);
                  setSplitOpen(false);
                }}
                onClose={() => setSplitOpen(false)}
              />
            </div>
          )}
        </div>
      )}
          </Suspense>
        </ChunkErrorBoundary>
        </div>
        {!zenMode && <MobileBottomNav onCreateNote={() => void handleCreateNote()} />}
      </div>

      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-900/90 dark:bg-zinc-100/90 text-white dark:text-zinc-900 text-xs font-medium shadow-lg hover:opacity-90 transition-opacity"
        >
          <MinimizeIcon size={13} />
          <span>Exit Focus (⌘⇧F)</span>
        </button>
      )}

      <AmbientAudioDock />

      <Suspense fallback={null}>
        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            user={user}
            folders={folders}
            onClose={() => setSettingsOpen(false)}
            onLogout={() => void handleLogout()}
            onAccountDeleted={() => {
              setSettingsOpen(false);
              signOut();
            }}
            onWorkspaceImported={async () => {
              await invalidateWorkspace();
              await queryClient.invalidateQueries({ queryKey: ['workspace'] });
              await queryClient.invalidateQueries({ queryKey: ['cloud-files'] });
            }}
            onOpenAppearance={() => setAppearanceOpen(true)}
            onStartTour={handleStartTour}
            onOpenShareCapture={() => {
              setSettingsOpen(false);
              setPendingShare(createSampleSharePayload());
            }}
          />
        )}

        {pendingShare && (
          <ShareCaptureModal
            payload={pendingShare}
            folders={folders}
            todayNotes={todayRegularNotes}
            onCreateNoteFromShare={handleCreateNoteFromShare}
            onAppendToTodayJournal={handleAppendToTodayJournal}
            onNavigateView={(nextView) => setView(nextView)}
            onClose={() => setPendingShare(null)}
          />
        )}

        {appearanceOpen && (
          <AppearanceStudioModal
            open={appearanceOpen}
            onClose={() => setAppearanceOpen(false)}
          />
        )}

        {tourOpen && (
          <GuidedTourOverlay
            open={tourOpen}
            onClose={handleCloseTour}
            onOpenTemplates={() => setTemplateGalleryOpen(true)}
            onOpenAppearance={() => setAppearanceOpen(true)}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          />
        )}

        {activeToolGuideId && <ToolGuideModal onStartTour={handleStartTour} />}

        {templateGalleryOpen && (
          <TemplateGalleryModal
            open={templateGalleryOpen}
            onClose={() => setTemplateGalleryOpen(false)}
            onSelectTemplate={(tpl) => void handleCreateNote(tpl)}
          />
        )}

        {importHtmlOpen && (
          <ImportHtmlModal
            open={importHtmlOpen}
            folders={folders}
            tags={tags}
            onClose={() => setImportHtmlOpen(false)}
            onCreateFolder={handleCreateFolder}
            onImportComplete={async (firstCreatedId, mode) => {
              await invalidateWorkspace();
              if (firstCreatedId !== null) {
                setView(mode === 'preserve' ? 'html' : 'all');
                setSelectedNoteId(firstCreatedId);
              }
            }}
          />
        )}

        {commandPaletteOpen && (
          <CommandPalette
            notes={allActiveNotes}
            folders={folders}
            tags={tags}
            onCreateNote={(tpl) => void handleCreateNote(tpl)}
            onOpenImportHtml={() => setImportHtmlOpen(true)}
            onOpenTemplateGallery={() => setTemplateGalleryOpen(true)}
            onOpenAppearance={() => setAppearanceOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onStartTour={handleStartTour}
            onLogout={() => void handleLogout()}
            onOpenNote={(note) => {
              setView(isHtmlDocument(note.content) ? 'html' : 'all');
              setSelectedNoteId(note.id);
            }}
          />
        )}
      </Suspense>
    </div>
  );
}
