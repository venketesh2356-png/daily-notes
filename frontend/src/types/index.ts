export interface User {
  id: number;
  email: string;
  createdAt?: string;
  /** False for accounts that can only sign in with Google. */
  hasPassword?: boolean;
}

export interface Folder {
  id: number;
  name: string;
  icon: string;
  color: string;
  position: number;
  userId: number;
  createdAt: string;
  updatedAt: string;
  noteCount?: number;
}

export interface Tag {
  id: number;
  name: string;
  color: string;
  userId?: number;
  noteCount?: number;
}

export interface NoteTag {
  noteId: number;
  tagId: number;
  tag: Tag;
}

export interface ChecklistItem {
  id?: number;
  noteId?: number;
  text: string;
  completed: boolean;
  position?: number;
}

export type ReminderRepeat = 'daily' | 'weekly' | 'monthly';

export interface Reminder {
  id: number;
  noteId: number;
  remindAt: string;
  message: string;
  repeat?: ReminderRepeat | null;
  /** The first time of a repeating reminder. */
  repeatFrom?: string | null;
  timeZone?: string | null;
  fired: boolean;
  createdAt: string;
  note?: {
    id: number;
    title: string;
    icon?: string | null;
  };
}

export interface Note {
  id: number;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  noteDate: string;
  userId: number;
  folderId: number | null;
  isPinned: boolean;
  isFavorite: boolean;
  isArchived: boolean;
  isTrashed: boolean;
  trashedAt: string | null;
  icon: string | null;
  coverColor: string | null;
  folder: Folder | null;
  tags: NoteTag[];
  reminders: Reminder[];
  checklistItems: ChecklistItem[];
}

export interface NoteVersion {
  id: number;
  noteId: number;
  title: string;
  content: string;
  label: string | null;
  wordCount: number;
  charCount: number;
  createdAt: string;
}

export interface NoteStats {
  all: number;
  today: number;
  html: number;
  favorites: number;
  archived: number;
  trash: number;
  unfiled: number;
}

export type ThemeMode = 'light' | 'dark';

export type AccentColor =
  | 'indigo'
  | 'violet'
  | 'sky'
  | 'emerald'
  | 'amber'
  | 'rose';

export type SurfaceTheme =
  | 'default'
  | 'sepia'
  | 'midnight'
  | 'forest'
  | 'nord';

export type EditorLineHeight = 'compact' | 'relaxed' | 'airy';

export type NavView =
  | 'hub'
  | 'search'
  | 'today'
  | 'all'
  | 'html'
  | 'files'
  | 'favorites'
  | 'folder'
  | 'tag'
  | 'board'
  | 'canvas'
  | 'graph'
  | 'study'
  | 'vault'
  | 'finance'
  | 'toolkit'
  | 'calendar'
  | 'insights'
  | 'archived'
  | 'trash';

export type EditorMode = 'visual' | 'markdown' | 'preview';

export type SortOption = 'updated' | 'created' | 'noteDate' | 'title';

export type EditorFont = 'sans' | 'serif' | 'mono';

export type EditorFontSize = 'sm' | 'base' | 'lg';

export type EditorWidth = 'narrow' | 'wide';

export type ListLayout = 'list' | 'grid';
