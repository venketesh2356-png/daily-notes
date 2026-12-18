import { create } from 'zustand';
import type {
  EditorFont,
  EditorFontSize,
  EditorMode,
  EditorWidth,
  ListLayout,
  NavView,
  SortOption,
  ThemeMode,
} from '../types';

const THEME_KEY = 'daily-notes-theme';
const SIDEBAR_KEY = 'daily-notes-sidebar-collapsed';
const EDITOR_MODE_KEY = 'daily-notes-editor-mode';
const SORT_KEY = 'daily-notes-sort';
const FONT_KEY = 'daily-notes-editor-font';
const FONT_SIZE_KEY = 'daily-notes-editor-font-size';
const WIDTH_KEY = 'daily-notes-editor-width';
const AUTOSAVE_KEY = 'daily-notes-autosave';
const SPELLCHECK_KEY = 'daily-notes-spellcheck';
const LAYOUT_KEY = 'daily-notes-list-layout';

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, val: string): void {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage errors
  }
}

function getInitialTheme(): ThemeMode {
  const saved = safeGet(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

function getInitialBool(key: string, fallback: boolean): boolean {
  const val = safeGet(key);
  if (val === 'true') return true;
  if (val === 'false') return false;
  return fallback;
}

function getInitialEditorMode(): EditorMode {
  const val = safeGet(EDITOR_MODE_KEY);
  if (val === 'visual' || val === 'markdown' || val === 'preview') return val;
  if (val === 'edit' || val === 'split') return 'visual';
  return 'visual';
}

function getInitialSort(): SortOption {
  const val = safeGet(SORT_KEY);
  if (val === 'updated' || val === 'created' || val === 'noteDate' || val === 'title') {
    return val;
  }
  return 'updated';
}

function getInitialFont(): EditorFont {
  const val = safeGet(FONT_KEY);
  if (val === 'sans' || val === 'serif' || val === 'mono') return val;
  return 'sans';
}

function getInitialFontSize(): EditorFontSize {
  const val = safeGet(FONT_SIZE_KEY);
  if (val === 'sm' || val === 'base' || val === 'lg') return val;
  return 'base';
}

function getInitialWidth(): EditorWidth {
  const val = safeGet(WIDTH_KEY);
  if (val === 'narrow' || val === 'wide') return val;
  return 'wide';
}

function getInitialLayout(): ListLayout {
  const val = safeGet(LAYOUT_KEY);
  if (val === 'list' || val === 'grid') return val;
  return 'list';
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

  // Interactive comfort & productivity toggles
  editorFont: EditorFont;
  editorFontSize: EditorFontSize;
  editorWidth: EditorWidth;
  autoSaveEnabled: boolean;
  spellCheckEnabled: boolean;
  listLayout: ListLayout;
  zenMode: boolean;

  // Interactive list filter toggles
  filterHasTasks: boolean;
  filterHasReminders: boolean;
  filterPinnedOnly: boolean;
  filterHtmlOnly: boolean;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setView: (
    view: NavView,
    opts?: { folderId?: number | 'unfiled' | null; tagId?: number | null }
  ) => void;
  setSelectedNoteId: (id: number | null) => void;
  setSearchQuery: (q: string) => void;
  setSortBy: (sort: SortOption) => void;
  setEditorMode: (mode: EditorMode) => void;
  setCommandPaletteOpen: (open: boolean) => void;

  setEditorFont: (font: EditorFont) => void;
  setEditorFontSize: (size: EditorFontSize) => void;
  setEditorWidth: (width: EditorWidth) => void;
  toggleAutoSave: () => void;
  toggleSpellCheck: () => void;
  setListLayout: (layout: ListLayout) => void;
  toggleListLayout: () => void;
  toggleZenMode: () => void;
  setZenMode: (zen: boolean) => void;
  toggleFilterHasTasks: () => void;
  toggleFilterHasReminders: () => void;
  toggleFilterPinnedOnly: () => void;
  toggleFilterHtmlOnly: () => void;
  clearFilters: () => void;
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

  editorFont: getInitialFont(),
  editorFontSize: getInitialFontSize(),
  editorWidth: getInitialWidth(),
  autoSaveEnabled: getInitialBool(AUTOSAVE_KEY, true),
  spellCheckEnabled: getInitialBool(SPELLCHECK_KEY, true),
  listLayout: getInitialLayout(),
  zenMode: false,

  filterHasTasks: false,
  filterHasReminders: false,
  filterPinnedOnly: false,
  filterHtmlOnly: false,

  setTheme: (theme) => {
    applyThemeToDom(theme);
    safeSet(THEME_KEY, theme);
    set({ theme });
  },

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'dark' ? 'light' : 'dark';
      applyThemeToDom(next);
      safeSet(THEME_KEY, next);
      return { theme: next };
    }),

  toggleSidebar: () =>
    set((state) => {
      const next = !state.sidebarCollapsed;
      safeSet(SIDEBAR_KEY, String(next));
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
    safeSet(SORT_KEY, sortBy);
    set({ sortBy });
  },

  setEditorMode: (editorMode) => {
    safeSet(EDITOR_MODE_KEY, editorMode);
    set({ editorMode });
  },

  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),

  setEditorFont: (editorFont) => {
    safeSet(FONT_KEY, editorFont);
    set({ editorFont });
  },

  setEditorFontSize: (editorFontSize) => {
    safeSet(FONT_SIZE_KEY, editorFontSize);
    set({ editorFontSize });
  },

  setEditorWidth: (editorWidth) => {
    safeSet(WIDTH_KEY, editorWidth);
    set({ editorWidth });
  },

  toggleAutoSave: () =>
    set((state) => {
      const next = !state.autoSaveEnabled;
      safeSet(AUTOSAVE_KEY, String(next));
      return { autoSaveEnabled: next };
    }),

  toggleSpellCheck: () =>
    set((state) => {
      const next = !state.spellCheckEnabled;
      safeSet(SPELLCHECK_KEY, String(next));
      return { spellCheckEnabled: next };
    }),

  setListLayout: (listLayout) => {
    safeSet(LAYOUT_KEY, listLayout);
    set({ listLayout });
  },

  toggleListLayout: () =>
    set((state) => {
      const next: ListLayout = state.listLayout === 'list' ? 'grid' : 'list';
      safeSet(LAYOUT_KEY, next);
      return { listLayout: next };
    }),

  toggleZenMode: () => set((state) => ({ zenMode: !state.zenMode })),

  setZenMode: (zenMode) => set({ zenMode }),

  toggleFilterHasTasks: () =>
    set((state) => ({ filterHasTasks: !state.filterHasTasks })),

  toggleFilterHasReminders: () =>
    set((state) => ({ filterHasReminders: !state.filterHasReminders })),

  toggleFilterPinnedOnly: () =>
    set((state) => ({ filterPinnedOnly: !state.filterPinnedOnly })),

  toggleFilterHtmlOnly: () =>
    set((state) => ({ filterHtmlOnly: !state.filterHtmlOnly })),

  clearFilters: () =>
    set({
      filterHasTasks: false,
      filterHasReminders: false,
      filterPinnedOnly: false,
      filterHtmlOnly: false,
    }),
}));
