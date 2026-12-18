import client from './client';
import type { Tag } from '../types';

export const tagsApi = {
  getTags: async (): Promise<Tag[]> => {
    const res = await client.get<Tag[]>('/tags');
    return res.data;
  },

  createTag: async (name: string, color = '#6366f1'): Promise<Tag> => {
    const res = await client.post<Tag>('/tags', { name, color });
    return res.data;
  },

  updateTag: async (id: number, data: { name?: string; color?: string }): Promise<Tag> => {
    const res = await client.patch<Tag>(`/tags/${id}`, data);
    return res.data;
  },

  deleteTag: async (id: number): Promise<void> => {
    await client.delete(`/tags/${id}`);
  },
};
