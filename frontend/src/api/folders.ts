import client from './client';
import type { Folder } from '../types';

export interface CreateFolderPayload {
  name: string;
  icon?: string;
  color?: string;
  position?: number;
}

export interface UpdateFolderPayload {
  name?: string;
  icon?: string;
  color?: string;
  position?: number;
}

export const foldersApi = {
  getFolders: async (): Promise<Folder[]> => {
    const res = await client.get<Folder[]>('/folders');
    return res.data;
  },

  createFolder: async (data: CreateFolderPayload): Promise<Folder> => {
    const res = await client.post<Folder>('/folders', data);
    return res.data;
  },

  updateFolder: async (id: number, data: UpdateFolderPayload): Promise<Folder> => {
    const res = await client.patch<Folder>(`/folders/${id}`, data);
    return res.data;
  },

  deleteFolder: async (id: number): Promise<void> => {
    await client.delete(`/folders/${id}`);
  },
};
