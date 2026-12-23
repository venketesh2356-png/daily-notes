import { localDayRange, localMonthRange } from '../utils/dayRange';
import { fetchPages } from '../utils/paging';
import client from './client';
import type {
  ChecklistItem,
  Note,
  NoteStats,
  NoteVersion,
  SortOption,
} from '../types';

export interface NoteVersionsResponse {
  versions: NoteVersion[];
  maxVersions: number;
  versionable: boolean;
}

export interface RestoreNoteVersionResponse {
  note: Note;
  safetyVersionId?: number | null;
}

export interface GetNotesParams {
  view?: 'all' | 'today' | 'html' | 'favorites' | 'archived' | 'trash';
  includeHtml?: boolean;
  folderId?: number | 'unfiled';
  tagId?: number;
  search?: string;
  date?: string;
  month?: string;
  sort?: SortOption;
  page?: number;
  limit?: number;
}

export interface CreateNotePayload {
  title?: string;
  content?: string;
  noteDate?: string;
  folderId?: number | null;
  icon?: string | null;
  coverColor?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  tagIds?: number[];
  checklistItems?: ChecklistItem[];
  /** The rest is for restoring a backup. */
  isArchived?: boolean;
  isTrashed?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateNotePayload {
  title?: string;
  content?: string;
  noteDate?: string;
  folderId?: number | null;
  icon?: string | null;
  coverColor?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  isArchived?: boolean;
  isTrashed?: boolean;
  tagIds?: number[];
  checklistItems?: ChecklistItem[];
  /** The version this edit started from. The API answers 409 if it is outdated. */
  baseUpdatedAt?: string;
  /** Keep the text this save replaces, because it came from another device. */
  keepOverwritten?: boolean;
}

export const notesApi = {
  getStats: async (): Promise<NoteStats> => {
    const res = await client.get<NoteStats>('/notes/stats', {
      params: localDayRange(),
    });
    return res.data;
  },

  getNotes: async (params?: GetNotesParams): Promise<Note[]> => {
    const queryParams = params
      ? {
          ...params,
          ...(params.view === 'today' && localDayRange()),
          ...(params.month && localMonthRange(params.month)),
          ...(params.date && localDayRange(params.date)),
          includeHtml: params.includeHtml ? '1' : undefined,
        }
      : undefined;
    const get = async (paging?: { page: number; limit: number }) =>
      (await client.get<Note[]>('/notes', { params: { ...queryParams, ...paging } }))
        .data;
    if (params?.limit === undefined) return get();
    return fetchPages(params.limit, (page, limit) => get({ page, limit }));
  },

  getNoteById: async (id: number): Promise<Note> => {
    const res = await client.get<Note>(`/notes/${id}`);
    return res.data;
  },

  createNote: async (data: CreateNotePayload): Promise<Note> => {
    const res = await client.post<Note>('/notes', data);
    return res.data;
  },

  updateNote: async (id: number, data: UpdateNotePayload): Promise<Note> => {
    const res = await client.patch<Note>(`/notes/${id}`, data);
    return res.data;
  },

  duplicateNote: async (id: number): Promise<Note> => {
    const res = await client.post<Note>(`/notes/${id}/duplicate`);
    return res.data;
  },

  trashNote: async (id: number): Promise<Note> => {
    const res = await client.post<Note>(`/notes/${id}/trash`);
    return res.data;
  },

  restoreNote: async (id: number): Promise<Note> => {
    const res = await client.post<Note>(`/notes/${id}/restore`);
    return res.data;
  },

  deleteNotePermanently: async (id: number): Promise<void> => {
    await client.delete(`/notes/${id}`);
  },

  emptyTrash: async (): Promise<{ deletedCount: number }> => {
    const res = await client.delete<{ deletedCount: number }>('/notes/trash');
    return res.data;
  },

  getNoteVersions: async (noteId: number): Promise<NoteVersionsResponse> => {
    const res = await client.get<NoteVersionsResponse>(
      `/notes/${noteId}/versions`
    );
    return res.data;
  },

  createNoteVersion: async (
    noteId: number,
    label?: string
  ): Promise<NoteVersion> => {
    const res = await client.post<NoteVersion>(`/notes/${noteId}/versions`, {
      label,
    });
    return res.data;
  },

  restoreNoteVersion: async (
    noteId: number,
    versionId: number
  ): Promise<RestoreNoteVersionResponse> => {
    const res = await client.post<RestoreNoteVersionResponse>(
      `/notes/${noteId}/versions/${versionId}/restore`
    );
    return res.data;
  },

  deleteNoteVersion: async (
    noteId: number,
    versionId: number
  ): Promise<void> => {
    await client.delete(`/notes/${noteId}/versions/${versionId}`);
  },
};
