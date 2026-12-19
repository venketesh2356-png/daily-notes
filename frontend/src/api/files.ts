import client from './client';

export interface CloudFile {
  id: number;
  name: string;
  category: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  publicUrl: string;
}

export interface CloudFilesListResponse {
  files: CloudFile[];
  totalCount: number;
  totalBytes: number;
}

export const FILE_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'pdfs', label: 'PDFs' },
  { id: 'images', label: 'Images' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'work', label: 'Work' },
  { id: 'personal', label: 'Personal' },
  { id: 'note-media', label: 'Note Media' },
] as const;

export const MAX_CLOUD_FILE_BYTES = 10 * 1024 * 1024;

export function inferCategoryFromFile(file: File): string {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return 'pdfs';
  }
  if (mime.startsWith('image/')) {
    return 'images';
  }
  return 'general';
}

export function isImageMime(mime: string): boolean {
  return mime.toLowerCase().startsWith('image/');
}

export function isPdfMime(mime: string): boolean {
  return mime.toLowerCase() === 'application/pdf';
}

export const filesApi = {
  listFiles: async (params?: {
    category?: string;
    search?: string;
  }): Promise<CloudFilesListResponse> => {
    const res = await client.get<CloudFilesListResponse>('/files', { params });
    return res.data;
  },

  uploadFile: async (file: File, category?: string): Promise<CloudFile> => {
    if (file.size > MAX_CLOUD_FILE_BYTES) {
      throw new Error(`"${file.name}" exceeds the 10 MB per-file limit.`);
    }
    const targetCategory = category || inferCategoryFromFile(file);
    try {
      const res = await client.post<CloudFile>('/files/upload', file, {
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-Filename': encodeURIComponent(file.name),
          'X-Category': targetCategory,
        },
        transformRequest: [(data) => data],
      });
      return res.data;
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { error?: string } };
      };
      const serverMsg = apiErr?.response?.data?.error;
      if (serverMsg) {
        throw new Error(serverMsg, { cause: err });
      }
      throw err;
    }
  },

  updateFile: async (
    id: number,
    data: { name?: string; category?: string }
  ): Promise<CloudFile> => {
    const res = await client.patch<CloudFile>(`/files/${id}`, data);
    return res.data;
  },

  deleteFile: async (id: number): Promise<void> => {
    await client.delete(`/files/${id}`);
  },
};
