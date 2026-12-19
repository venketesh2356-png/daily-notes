import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { authApi } from './api/auth';
import { foldersApi } from './api/folders';
import { notesApi } from './api/notes';
import type { GetNotesParams, UpdateNotePayload } from './api/notes';
import { remindersApi } from './api/reminders';
import { tagsApi } from './api/tags';
import AmbientAudioDock from './components/workspace/AmbientAudioDock';
import CalendarView from './components/workspace/CalendarView';
import CanvasStudioView from './components/workspace/CanvasStudioView';
import CommandHubView from './components/workspace/CommandHubView';
import CommandPalette from './components/workspace/CommandPalette';
import FilesVaultView from './components/workspace/FilesVaultView';
import FinanceView from './components/workspace/FinanceView';
import ImportHtmlModal from './components/workspace/ImportHtmlModal';
import InsightsView from './components/workspace/InsightsView';
import MobileBottomNav from './components/workspace/MobileBottomNav';
import NoteEditorPane from './components/editor/NoteEditorPane';
import NoteListPane from './components/workspace/NoteListPane';
import SettingsModal from './components/workspace/SettingsModal';
import Sidebar from './components/workspace/Sidebar';
import TaskBoardView from './components/workspace/TaskBoardView';
import VaultView from './components/workspace/VaultView';
import WorkToolkitView from './components/workspace/WorkToolkitView';
import { MinimizeIcon } from './components/ui/Icons';
import { useReminderPoller } from './hooks/useReminderPoller';
import Login from './pages/Login';
import { useUIStore } from './store/uiStore';
import type { Folder, Note, Tag, User } from './types';
import { isChunkedContent, isHtmlDocument } from './utils/htmlImport';
import type { NoteTemplate } from './utils/templates';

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

  const {
    activeView,
    activeFolderId,
    activeTagId,
    selectedNoteId,
    setSelectedNoteId,
    searchQuery,
    sortBy,
    setView,
    toggleSidebar,
    setCommandPaletteOpen,
    commandPaletteOpen,
    zenMode,
    toggleZenMode,
    setZenMode,
    setEditorMode,
  } = useUIStore();

  // Verify stored token on mount and listen for 401 unauthorized events
  useEffect(() => {
    const handleUnauthorized = () => {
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
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
        }
      })
      .catch(() => {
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

  // Global keyboard shortcuts: Cmd/Ctrl+K (Command Palette), Cmd/Ctrl+\ (Sidebar), Cmd/Ctrl+Shift+F (Zen Mode)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (isMod && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
      } else if (isMod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleZenMode();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen, toggleSidebar, toggleZenMode]);

  const isAuthenticated = Boolean(authToken && user);

  useReminderPoller(isAuthenticated, (noteId) => {
    setView('all');
    setSelectedNoteId(noteId);
  });

  const notesQueryParams = useMemo<GetNotesParams>(() => {
    const params: GetNotesParams = {
      sort: sortBy,
      limit: 150,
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

  const isOsFullView =
    activeView === 'hub' ||
    activeView === 'files' ||
    activeView === 'board' ||
    activeView === 'canvas' ||
    activeView === 'vault' ||
    activeView === 'finance' ||
    activeView === 'toolkit' ||
    activeView === 'calendar' ||
    activeView === 'insights';

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ['notes', notesQueryParams],
    queryFn: () => notesApi.getNotes(notesQueryParams),
    enabled: isAuthenticated && !isOsFullView,
  });

  // Also fetch recent active notes (including HTML files) for Command Palette & Hub
  const { data: allActiveNotes = [] } = useQuery({
    queryKey: ['notes', 'palette'],
    queryFn: () => notesApi.getNotes({ view: 'all', includeHtml: true, limit: 150 }),
    enabled: isAuthenticated,
  });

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
    queryFn: () => notesApi.getStats(),
    enabled: isAuthenticated,
  });

  const { data: folders = [] } = useQuery({
    queryKey: ['folders'],
    queryFn: () => foldersApi.getFolders(),
    enabled: isAuthenticated,
  });

  const { data: tags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: () => tagsApi.getTags(),
    enabled: isAuthenticated,
  });

  const selectedNoteInList = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const needsFullFetch = Boolean(
    selectedNoteId !== null &&
      (!selectedNoteInList || isChunkedContent(selectedNoteInList.content))
  );

  const { data: fetchedSelectedNote, isFetching: fetchingFullNote } = useQuery({
    queryKey: ['note', selectedNoteId],
    queryFn: () => notesApi.getNoteById(selectedNoteId!),
    enabled: isAuthenticated && needsFullFetch,
  });

  const selectedNote: Note | null = useMemo(() => {
    if (fetchedSelectedNote && fetchedSelectedNote.id === selectedNoteId) {
      return fetchedSelectedNote;
    }
    return selectedNoteInList ?? null;
  }, [fetchedSelectedNote, selectedNoteId, selectedNoteInList]);

  const invalidateWorkspace = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notes'] }),
      queryClient.invalidateQueries({ queryKey: ['folders'] }),
      queryClient.invalidateQueries({ queryKey: ['tags'] }),
    ]);
  }, [queryClient]);

  const handleCreateNote = async (
    template?: NoteTemplate,
    customDateIso?: string
  ) => {
    try {
      const created = await notesApi.createNote({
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
      });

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
      setSelectedNoteId(created.id);
      await invalidateWorkspace();
      toast.success('Note created');
    } catch {
      toast.error('Failed to create note');
    }
  };

  const handleUpdateNote = async (id: number, data: UpdateNotePayload) => {
    try {
      await notesApi.updateNote(id, data);
      await invalidateWorkspace();
      if (selectedNoteId === id) {
        await queryClient.invalidateQueries({ queryKey: ['note', id] });
      }
    } catch {
      toast.error('Failed to save changes');
      throw new Error('Failed to update note');
    }
  };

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
    message: string
  ) => {
    try {
      await remindersApi.createReminder({ noteId, remindAt, message });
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

  const handleOpenOrCreateWikiLink = async (rawTitle: string) => {
    const targetTitle = rawTitle.trim();
    if (!targetTitle) return;
    const targetLower = targetTitle.toLowerCase();
    const existing =
      allActiveNotes.find((n) => n.title.trim().toLowerCase() === targetLower) ??
      notes.find((n) => n.title.trim().toLowerCase() === targetLower);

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

  const handleLogout = () => {
    localStorage.removeItem('authToken');
    setAuthToken(null);
    setUser(null);
    setSelectedNoteId(null);
    setZenMode(false);
    queryClient.clear();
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
      <Login
        onLogin={(token, loggedInUser) => {
          setAuthToken(token);
          setUser(loggedInUser);
        }}
      />
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 relative">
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
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={handleLogout}
        />
      )}

      <div
        className={`flex-1 min-w-0 h-full flex overflow-hidden ${
          !zenMode && (!selectedNoteId || isOsFullView) ? 'pb-14 md:pb-0' : ''
        }`}
      >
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
          onOpenImportHtml={() => setImportHtmlOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={handleLogout}
          onSaveToNote={handleSaveToolToNote}
        />
      ) : activeView === 'files' && !zenMode ? (
        <FilesVaultView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'board' && !zenMode ? (
        <TaskBoardView onSaveToNote={handleSaveToolToNote} />
      ) : activeView === 'canvas' && !zenMode ? (
        <CanvasStudioView onSaveToNote={handleSaveToolToNote} />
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
              } w-full md:w-auto h-full shrink-0`}
            >
              <NoteListPane
                notes={notes}
                folders={folders}
                tags={tags}
                loading={notesLoading}
                onSelectNote={(id) => setSelectedNoteId(id)}
                onCreateNote={() => void handleCreateNote()}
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
            } flex-1 min-w-0 h-full`}
          >
            <NoteEditorPane
              note={selectedNote}
              loadingFullNote={Boolean(
                selectedNote &&
                  isChunkedContent(selectedNote.content) &&
                  fetchingFullNote
              )}
              allNotes={allActiveNotes}
              folders={folders}
              tags={tags}
              onUpdateNote={handleUpdateNote}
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
              onBackMobile={() => setSelectedNoteId(null)}
            />
          </div>
        </div>
      )}
      </div>

      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-900/90 dark:bg-zinc-100/90 text-white dark:text-zinc-900 text-xs font-medium shadow-lg hover:opacity-90 transition-opacity"
        >
          <MinimizeIcon size={13} />
          <span>Exit Focus (⌘⇧F)</span>
        </button>
      )}

      {!zenMode && (!selectedNoteId || isOsFullView) && (
        <MobileBottomNav onCreateNote={() => void handleCreateNote()} />
      )}

      <AmbientAudioDock />

      <SettingsModal
        open={settingsOpen}
        user={user}
        onClose={() => setSettingsOpen(false)}
        onLogout={handleLogout}
        onAccountDeleted={() => {
          setSettingsOpen(false);
          handleLogout();
        }}
      />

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

      <CommandPalette
        notes={allActiveNotes}
        folders={folders}
        tags={tags}
        onCreateNote={(tpl) => void handleCreateNote(tpl)}
        onOpenImportHtml={() => setImportHtmlOpen(true)}
        onLogout={handleLogout}
        onOpenNote={(note) => {
          setView(isHtmlDocument(note.content) ? 'html' : 'all');
          setSelectedNoteId(note.id);
        }}
      />
    </div>
  );
}
