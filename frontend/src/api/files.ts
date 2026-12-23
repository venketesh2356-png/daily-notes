import client from './client';
import {
  compressImageForUpload,
  type ImageCompressionResult,
} from '../utils/imageCompress';
import { filePath, fromBase64, type BackupFile } from '../utils/backupFiles';

export interface CloudFile {
  id: number;
  name: string;
  category: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  /** The lasting address, for notes and backups. It does not open the file by itself. */
  publicUrl: string;
  /** Opens the file for a day or two. */
  viewUrl: string;
  /** Opens the file for a week, to send to someone. */
  sendUrl: string;
}

export interface CloudFilesListResponse {
  files: CloudFile[];
  totalCount: number;
  totalBytes: number;
  maxFileSizeBytes?: number;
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

export const MAX_FREE_CLOUD_FILE_BYTES = 2 * 1024 * 1024;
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

  uploadFileWithStats: async (
    file: File,
    category?: string,
    maxAllowedBytes?: number
  ): Promise<{ file: CloudFile; compression: ImageCompressionResult }> => {
    const compression = await compressImageForUpload(file);
    const prepared = compression.file;
    const limitBytes = maxAllowedBytes ?? MAX_CLOUD_FILE_BYTES;
    if (prepared.size > limitBytes) {
      const limitLabel = `${Math.round((limitBytes / (1024 * 1024)) * 10) / 10} MB`;
      throw new Error(`"${file.name}" exceeds the ${limitLabel} per-file limit.`);
    }
    const targetCategory = category || inferCategoryFromFile(prepared);
    try {
      const res = await client.post<CloudFile>('/files/upload', prepared, {
        headers: {
          'Content-Type': prepared.type || 'application/octet-stream',
          'X-Filename': encodeURIComponent(prepared.name),
          'X-Category': targetCategory,
        },
        transformRequest: [(data) => data],
      });
      return { file: res.data, compression };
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

  uploadFile: async (
    file: File,
    category?: string,
    maxAllowedBytes?: number
  ): Promise<CloudFile> => {
    const res = await filesApi.uploadFileWithStats(file, category, maxAllowedBytes);
    return res.file;
  },

  downloadBytes: async (file: { publicUrl: string }): Promise<Uint8Array> => {
    const res = await client.get<ArrayBuffer>(`/uploads/file/${filePath(file.publicUrl)}`, {
      responseType: 'arraybuffer',
    });
    return new Uint8Array(res.data);
  },

  /** Put a file from a backup back exactly as it was, at its old address if that is free. */
  restoreFile: async (file: BackupFile): Promise<CloudFile> => {
    const res = await client.post<CloudFile>('/files/upload', new Blob([fromBase64(file.data)]), {
      headers: {
        'Content-Type': file.contentType,
        'X-Filename': encodeURIComponent(file.name),
        'X-Category': file.category,
        'X-Created-At': file.createdAt,
        'X-Restore-Path': filePath(file.publicUrl),
      },
      transformRequest: [(data) => data],
    });
    return res.data;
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
