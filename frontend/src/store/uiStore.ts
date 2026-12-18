import { create } from 'zustand';
import type { EditorMode, NavView, SortOption, ThemeMode } from '../types';

const THEME_KEY = 'daily-notes-theme';
const SIDEBAR_KEY = 'daily-notes-sidebar-collapsed';
const EDITOR_MODE_KEY = 'daily-notes-editor-mode';
const SORT_KEY = 'daily-notes-sort';

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function getInitialBool(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
  } catch {
    // ignore
  }
  return fallback;
}

function getInitialEditorMode(): EditorMode {
  try {
    const val = localStorage.getItem(EDITOR_MODE_KEY);
    if (val === 'edit' || val === 'split' || val === 'preview') return val;
  } catch {
    // ignore
  }
  return 'split';
}

function getInitialSort(): SortOption {
  try {
    const val = localStorage.getItem(SORT_KEY);
    if (val === 'updated' || val === 'created' || val === 'noteDate' || val === 'title') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'updated';
}

function applyThemeToDom(theme: ThemeMode) {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
}

interface UIState {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  activeView: NavView;
  activeFolderId: number | 'unfiled' | null;
  activeTagId: number | null;
  selectedNoteId: number | null;
  searchQuery: string;
  sortBy: SortOption;
  editorMode: EditorMode;
  commandPaletteOpen: boolean;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setView: (view: NavView, opts?: { folderId?: number | 'unfiled' | null; tagId?: number | null }) => void;
  setSelectedNoteId: (id: number | null) => void;
  setSearchQuery: (q: string) => void;
  setSortBy: (sort: SortOption) => void;
  setEditorMode: (mode: EditorMode) => void;
  setCommandPaletteOpen: (open: boolean) => void;
}

const initialTheme = getInitialTheme();
applyThemeToDom(initialTheme);

export const useUIStore = create<UIState>((set) => ({
  theme: initialTheme,
  sidebarCollapsed: getInitialBool(SIDEBAR_KEY, false),
  mobileSidebarOpen: false,
  activeView: 'all',
  activeFolderId: null,
  activeTagId: null,
  selectedNoteId: null,
  searchQuery: '',
  sortBy: getInitialSort(),
  editorMode: getInitialEditorMode(),
  commandPaletteOpen: false,

  setTheme: (theme) => {
    applyThemeToDom(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
    set({ theme });
  },

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'dark' ? 'light' : 'dark';
      applyThemeToDom(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      return { theme: next };
    }),

  toggleSidebar: () =>
    set((state) => {
      const next = !state.sidebarCollapsed;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        // ignore
      }
      return { sidebarCollapsed: next };
    }),

  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  setView: (view, opts) =>
    set({
      activeView: view,
      activeFolderId: view === 'folder' ? (opts?.folderId ?? null) : null,
      activeTagId: view === 'tag' ? (opts?.tagId ?? null) : null,
      mobileSidebarOpen: false,
    }),

  setSelectedNoteId: (id) => set({ selectedNoteId: id }),

  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setSortBy: (sortBy) => {
    try {
      localStorage.setItem(SORT_KEY, sortBy);
    } catch {
      // ignore
    }
    set({ sortBy });
  },

  setEditorMode: (editorMode) => {
    try {
      localStorage.setItem(EDITOR_MODE_KEY, editorMode);
    } catch {
      // ignore
    }
    set({ editorMode });
  },

  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
}));
