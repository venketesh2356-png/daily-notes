export interface ImageCompressionResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  wasCompressed: boolean;
}

const COMPRESSIBLE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const DEFAULT_MAX_DIM = 1920;
const DEFAULT_QUALITY = 0.8;
const DEFAULT_MIN_BYTES = 120 * 1024;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function replaceExtension(filename: string, ext: string): string {
  const cleaned = filename.trim() || 'image';
  const dotIdx = cleaned.lastIndexOf('.');
  const base = dotIdx > 0 ? cleaned.slice(0, dotIdx) : cleaned;
  return `${base}.${ext}`;
}

export async function compressImageForUpload(
  file: File,
  opts?: { maxDim?: number; quality?: number; minBytes?: number }
): Promise<ImageCompressionResult> {
  const originalBytes = file.size;
  const unchanged: ImageCompressionResult = {
    file,
    originalBytes,
    compressedBytes: originalBytes,
    wasCompressed: false,
  };

  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  const minBytes = opts?.minBytes ?? DEFAULT_MIN_BYTES;
  if (!COMPRESSIBLE_IMAGE_TYPES.has(mime) || originalBytes < minBytes) {
    return unchanged;
  }

  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return unchanged;
  }

  const maxDim = opts?.maxDim ?? DEFAULT_MAX_DIM;
  const quality = opts?.quality ?? DEFAULT_QUALITY;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImage(objectUrl);
    const naturalW = img.naturalWidth || img.width || 1;
    const naturalH = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return unchanged;
    ctx.drawImage(img, 0, 0, width, height);

    let targetMime = 'image/webp';
    let targetExt = 'webp';
    let blob = await canvasToBlob(canvas, targetMime, quality);

    if (!blob || blob.type !== 'image/webp') {
      targetMime = 'image/jpeg';
      targetExt = 'jpg';
      blob = await canvasToBlob(canvas, targetMime, quality);
    }

    if (!blob || blob.size === 0 || blob.size >= originalBytes * 0.92) {
      return unchanged;
    }

    const compressedFile = new File(
      [blob],
      replaceExtension(file.name, targetExt),
      {
        type: targetMime,
        lastModified: file.lastModified || Date.now(),
      }
    );

    return {
      file: compressedFile,
      originalBytes,
      compressedBytes: compressedFile.size,
      wasCompressed: true,
    };
  } catch {
    return unchanged;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
