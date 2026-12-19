import client from './client';

export interface NoteShareStatus {
  shared: boolean;
  token?: string;
  hasPassword?: boolean;
  expiresAt?: string | null;
  viewCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SaveSharePayload {
  password?: string | null;
  expiresInDays?: number | null;
  regenerate?: boolean;
}

export interface PublicSharedNote {
  title: string;
  content: string;
  noteDate: string;
  updatedAt: string;
  icon: string | null;
  coverColor: string | null;
  tags: Array<{ name: string; color: string }>;
  checklistItems: Array<{ text: string; completed: boolean }>;
}

export type PublicShareResponse =
  | {
      requiresPassword: true;
      title: string;
      icon: string | null;
      expiresAt: string | null;
    }
  | {
      requiresPassword: false;
      note: PublicSharedNote;
      share: {
        expiresAt: string | null;
        viewCount: number;
        createdAt: string;
      };
    };

export class PublicShareError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'PublicShareError';
    this.status = status;
  }
}

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

async function parsePublicResponse(res: Response): Promise<PublicShareResponse> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
  } & Partial<PublicShareResponse>;

  if (!res.ok) {
    throw new PublicShareError(
      data.error || 'Unable to load shared link',
      res.status
    );
  }

  return data as PublicShareResponse;
}

export const sharesApi = {
  getShareStatus: async (noteId: number): Promise<NoteShareStatus> => {
    const res = await client.get<NoteShareStatus>(`/notes/${noteId}/share`);
    return res.data;
  },

  saveShare: async (
    noteId: number,
    payload: SaveSharePayload
  ): Promise<NoteShareStatus> => {
    const res = await client.post<NoteShareStatus>(
      `/notes/${noteId}/share`,
      payload
    );
    return res.data;
  },

  revokeShare: async (noteId: number): Promise<NoteShareStatus> => {
    const res = await client.delete<NoteShareStatus>(`/notes/${noteId}/share`);
    return res.data;
  },

  getPublicShare: async (token: string): Promise<PublicShareResponse> => {
    const res = await fetch(`${API_BASE}/public/share/${encodeURIComponent(token)}`);
    return parsePublicResponse(res);
  },

  unlockPublicShare: async (
    token: string,
    password: string
  ): Promise<PublicShareResponse> => {
    const res = await fetch(
      `${API_BASE}/public/share/${encodeURIComponent(token)}/unlock`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      }
    );
    return parsePublicResponse(res);
  },
};
