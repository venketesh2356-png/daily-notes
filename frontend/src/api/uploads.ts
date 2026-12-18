import client from './client';

export interface UploadStatusResponse {
  configured: boolean;
  mode?: 'direct' | 'presign' | 'inline';
  maxSizeBytes: number;
  allowedTypes: string[];
}

export interface PresignResponse {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  expiresIn: number;
}

const INLINE_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_INLINE_DATA_CHARS = 360_000;

let cachedStatusPromise: Promise<UploadStatusResponse> | null = null;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

function renderScaledDataUrl(
  img: HTMLImageElement,
  maxDim: number,
  mime: string,
  quality: number
): string {
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round((img.width || 1) * scale));
  const height = Math.max(1, Math.round((img.height || 1) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL(mime, quality);
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const mime = file.type.toLowerCase();
  if (!INLINE_IMAGE_TYPES.has(mime)) {
    throw new Error('Only images (PNG, JPG, WebP, GIF) can be embedded inline.');
  }

  if (mime === 'image/gif' && file.size <= 350 * 1024) {
    return readFileAsDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    if (mime === 'image/png' && file.size <= 250 * 1024) {
      const pngUrl = renderScaledDataUrl(img, 1280, 'image/png', 0.92);
      if (pngUrl.length <= MAX_INLINE_DATA_CHARS) {
        return pngUrl;
      }
    }

    const firstPass = renderScaledDataUrl(img, 1280, 'image/jpeg', 0.82);
    if (firstPass.length <= MAX_INLINE_DATA_CHARS) {
      return firstPass;
    }

    const secondPass = renderScaledDataUrl(img, 900, 'image/jpeg', 0.68);
    if (secondPass.length <= MAX_INLINE_DATA_CHARS) {
      return secondPass;
    }

    return renderScaledDataUrl(img, 720, 'image/jpeg', 0.56);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function getCachedUploadStatus(): Promise<UploadStatusResponse> {
  if (!cachedStatusPromise) {
    cachedStatusPromise = uploadsApi.getStatus().catch(() => ({
      configured: false,
      mode: 'inline' as const,
      maxSizeBytes: 10 * 1024 * 1024,
      allowedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    }));
  }
  return cachedStatusPromise;
}

export const uploadsApi = {
  getStatus: async (): Promise<UploadStatusResponse> => {
    const res = await client.get<UploadStatusResponse>('/uploads/status');
    return res.data;
  },

  presignUpload: async (data: {
    filename: string;
    contentType: string;
    sizeBytes: number;
  }): Promise<PresignResponse> => {
    const res = await client.post<PresignResponse>('/uploads/presign', data);
    return res.data;
  },

  uploadFile: async (file: File): Promise<string> => {
    const status = await getCachedUploadStatus();
    if (!status.configured || status.mode === 'inline') {
      return compressImageToDataUrl(file);
    }

    try {
      if (status.mode === 'direct') {
        const res = await client.post<{ publicUrl: string }>(
          '/uploads/direct',
          file,
          {
            headers: {
              'Content-Type': file.type || 'application/octet-stream',
              'X-Filename': encodeURIComponent(file.name),
            },
            transformRequest: [(data) => data],
          }
        );
        return res.data.publicUrl;
      }

      const presigned = await uploadsApi.presignUpload({
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      });

      const uploadRes = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
        },
        body: file,
      });

      if (!uploadRes.ok) {
        throw new Error(`Upload failed with status ${uploadRes.status}`);
      }

      return presigned.publicUrl;
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { status?: number; data?: { error?: string } };
      };
      const httpStatus = apiErr?.response?.status;
      if (httpStatus === 503) {
        return compressImageToDataUrl(file);
      }
      if (
        (httpStatus === 413 || httpStatus === 507) &&
        apiErr.response?.data?.error
      ) {
        throw new Error(apiErr.response.data.error, { cause: err });
      }
      throw err;
    }
  },
};
