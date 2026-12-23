import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useEscape } from '../../hooks/useEscape';
import toast from 'react-hot-toast';
import { formatByteSize } from '../../utils/htmlImport';
import { compressImageForUpload } from '../../utils/imageCompress';
import {
  deleteDriveFile,
  disconnectGoogleDrive,
  downloadDriveFileBlob,
  DriveAuthError,
  getValidDriveToken,
  listDriveFiles,
  loadDriveMeta,
  MAX_GDRIVE_FILE_BYTES,
  refreshDriveQuota,
  uploadBlobToDrive,
  type GoogleDriveFile,
  type GoogleDriveMeta,
} from '../../utils/googleDrive';
import { ToolGuideButton } from '../ui/ToolGuide';
import GoogleDriveConnectCard from './GoogleDriveConnectCard';
import {
  CloudIcon,
  DownloadIcon,
  ExternalLinkIcon,
  EyeIcon,
  FileTextIcon,
  LogOutIcon,
  RotateCcwIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from '../ui/Icons';

interface GoogleDriveFilesPaneProps {
  search: string;
  layout: 'grid' | 'list';
  onSaveToNote: (title: string, content: string) => Promise<void>;
  onConnectionChange?: (connected: boolean) => void;
}

function getDriveBadge(file: GoogleDriveFile): { label: string; className: string } {
  const mime = file.mimeType.toLowerCase();
  const ext = file.name.split('.').pop()?.toUpperCase() || '';
  if (mime === 'application/pdf') {
    return {
      label: 'PDF',
      className:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    };
  }
  if (mime.startsWith('image/')) {
    return {
      label: ext || 'IMG',
      className:
        'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60',
    };
  }
  if (mime === 'text/html') {
    return {
      label: 'HTML',
      className:
        'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60',
    };
  }
  if (mime.includes('zip')) {
    return {
      label: 'ZIP',
      className:
        'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/60',
    };
  }
  return {
    label: ext || 'FILE',
    className:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  };
}

function canPreviewFile(file: GoogleDriveFile): boolean {
  return (
    file.mimeType.startsWith('image/') || file.mimeType === 'application/pdf'
  );
}

export default function GoogleDriveFilesPane({
  search,
  layout,
  onSaveToNote,
  onConnectionChange,
}: GoogleDriveFilesPaneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [meta, setMeta] = useState<GoogleDriveMeta | null>(() => loadDriveMeta());
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getValidDriveToken()));
  const [files, setFiles] = useState<GoogleDriveFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<{
    file: GoogleDriveFile;
    objectUrl: string;
  } | null>(null);
  useEscape(() => {
    if (preview) URL.revokeObjectURL(preview.objectUrl);
    setPreview(null);
  }, preview !== null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);

  const isConnected = hasToken && Boolean(meta);

  const handleAuthLost = () => {
    setHasToken(false);
    onConnectionChange?.(false);
  };

  const fetchFiles = async () => {
    if (!getValidDriveToken()) {
      handleAuthLost();
      return;
    }
    setLoading(true);
    try {
      const [list, freshMeta] = await Promise.all([
        listDriveFiles('files'),
        refreshDriveQuota(),
      ]);
      setFiles(list);
      if (freshMeta) setMeta(freshMeta);
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) {
        handleAuthLost();
        toast.error(err.message);
      } else {
        toast.error(
          err instanceof Error ? err.message : 'Failed to load Drive files'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isConnected) return;
    let cancelled = false;
    Promise.all([listDriveFiles('files'), refreshDriveQuota()])
      .then(([list, freshMeta]) => {
        if (cancelled) return;
        setFiles(list);
        if (freshMeta) setMeta(freshMeta);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof DriveAuthError) {
          setHasToken(false);
          onConnectionChange?.(false);
          toast.error(err.message);
        } else {
          toast.error(
            err instanceof Error ? err.message : 'Failed to load Drive files'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isConnected, onConnectionChange]);

  useEffect(() => {
    return () => {
      if (preview?.objectUrl) {
        URL.revokeObjectURL(preview.objectUrl);
      }
    };
  }, [preview]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.name.toLowerCase().includes(q));
  }, [files, search]);

  const handleUpload = async (fileList: FileList | File[]) => {
    const items = Array.from(fileList);
    if (items.length === 0) return;

    setUploading(true);
    let uploadedCount = 0;
    let savedBytes = 0;

    try {
      for (let i = 0; i < items.length; i++) {
        const raw = items[i];
        setUploadStatus(
          `Uploading ${i + 1}/${items.length} to Google Drive: ${raw.name}`
        );
        try {
          const compression = await compressImageForUpload(raw);
          const prepared = compression.file;
          if (prepared.size > MAX_GDRIVE_FILE_BYTES) {
            toast.error(`"${raw.name}" exceeds the 50 MB Google Drive limit.`);
            continue;
          }
          await uploadBlobToDrive(
            prepared,
            prepared.name,
            prepared.type || 'application/octet-stream',
            'files'
          );
          if (compression.wasCompressed) {
            savedBytes += Math.max(
              0,
              compression.originalBytes - compression.compressedBytes
            );
          }
          uploadedCount++;
        } catch (err: unknown) {
          if (err instanceof DriveAuthError) {
            handleAuthLost();
            toast.error(err.message);
            break;
          }
          toast.error(
            err instanceof Error ? err.message : `Failed to upload ${raw.name}`
          );
        }
      }

      if (uploadedCount > 0) {
        const savedSuffix =
          savedBytes > 0 ? ` (saved ${formatByteSize(savedBytes)} via WebP)` : '';
        toast.success(
          `Uploaded ${uploadedCount} ${uploadedCount === 1 ? 'file' : 'files'} to Google Drive${savedSuffix}`
        );
        await fetchFiles();
      }
    } finally {
      setUploading(false);
      setUploadStatus(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      void handleUpload(e.dataTransfer.files);
    }
  };

  const handlePreview = async (file: GoogleDriveFile) => {
    setPreviewLoadingId(file.id);
    try {
      const blob = await downloadDriveFileBlob(file.id);
      if (preview?.objectUrl) URL.revokeObjectURL(preview.objectUrl);
      const objectUrl = URL.createObjectURL(blob);
      setPreview({ file, objectUrl });
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) handleAuthLost();
      toast.error(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleDownload = async (file: GoogleDriveFile) => {
    try {
      const blob = await downloadDriveFileBlob(file.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) handleAuthLost();
      toast.error(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleDelete = async (file: GoogleDriveFile) => {
    if (
      !window.confirm(`Delete "${file.name}" from your Google Drive ("Daily Notes OS/Files")?`)
    ) {
      return;
    }
    try {
      await deleteDriveFile(file.id);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      toast.success('Deleted from Google Drive');
      const fresh = await refreshDriveQuota();
      if (fresh) setMeta(fresh);
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) handleAuthLost();
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleCreateNoteLink = async (file: GoogleDriveFile) => {
    const link = file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`;
    const md = `### Google Drive File\n\n[📄 ${file.name}](${link})\n\n- **Storage:** My Google Drive (0 MB Cloudflare R2 used)\n- **Type:** ${file.mimeType}\n- **Size:** ${formatByteSize(file.size)}`;
    const title = file.name.replace(/\.[^.]+$/, '') || file.name;
    await onSaveToNote(title, md);
  };

  const handleDisconnect = () => {
    disconnectGoogleDrive();
    setMeta(null);
    setHasToken(false);
    setFiles([]);
    onConnectionChange?.(false);
    toast.success('Google Drive disconnected');
  };

  if (!isConnected) {
    return (
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-4">
        <div className="max-w-2xl mx-auto flex justify-end">
          <ToolGuideButton guideId="google-drive" />
        </div>
        <GoogleDriveConnectCard
          existingMeta={meta}
          onConnected={(connectedMeta) => {
            setMeta(connectedMeta);
            setHasToken(true);
            onConnectionChange?.(true);
          }}
        />
      </div>
    );
  }

  const quotaPct =
    meta && meta.quotaLimit > 0
      ? Math.min(100, Math.round((meta.quotaUsed / meta.quotaLimit) * 1000) / 10)
      : 0;

  return (
    <div
      className="flex-1 min-h-0 flex flex-col relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      {dragging && (
        <div className="absolute inset-0 z-40 bg-emerald-600/15 backdrop-blur-xs border-2 border-dashed border-emerald-500 flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-white dark:bg-[#161922] px-8 py-6 shadow-2xl text-center space-y-1.5 border border-emerald-200 dark:border-emerald-800">
            <CloudIcon size={30} className="mx-auto text-emerald-600" />
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop files to upload to your Google Drive
            </div>
            <div className="text-xs text-zinc-500">
              Saved in Daily Notes OS/Files · Up to 50 MB each · 0 MB R2 used
            </div>
          </div>
        </div>
      )}

      {/* Drive Status & Actions Bar */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-emerald-50/50 dark:bg-emerald-950/15 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 text-xs min-w-0">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="truncate max-w-[200px]">{meta?.email}</span>
          </span>
          {meta && meta.quotaLimit > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
              <span>
                {formatByteSize(meta.quotaUsed)} / {formatByteSize(meta.quotaLimit)}
              </span>
              <span className="w-16 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden inline-block">
                <span
                  className="block h-full bg-emerald-500"
                  style={{ width: `${quotaPct}%` }}
                />
              </span>
            </span>
          )}
          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium hidden md:inline">
            Folder: Daily Notes OS/Files (0 MB R2 used)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <ToolGuideButton guideId="google-drive" />
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleUpload(e.target.files);
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <UploadIcon size={13} />
            <span>{uploading ? 'Uploading...' : 'Upload to Drive'}</span>
          </button>
          <button
            type="button"
            onClick={() => void fetchFiles()}
            disabled={loading}
            title="Refresh Drive files"
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800"
          >
            <RotateCcwIcon size={13} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={handleDisconnect}
            title="Disconnect Google Drive"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900"
          >
            <LogOutIcon size={12} />
            <span className="hidden sm:inline">Disconnect</span>
          </button>
        </div>
      </div>

      {uploadStatus && (
        <div className="px-6 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200/80 dark:border-emerald-900/60 text-xs font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
          {uploadStatus}
        </div>
      )}

      {/* File List / Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {loading && files.length === 0 ? (
          <div className="py-20 text-center text-xs text-zinc-400">
            Loading files from Google Drive...
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="py-20 text-center space-y-2 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl bg-white/60 dark:bg-[#161922]/50">
            <CloudIcon size={28} className="mx-auto text-emerald-500/70" />
            <div className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
              {search.trim()
                ? 'No matching Google Drive files'
                : 'Your Google Drive folder is empty'}
            </div>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Drag &amp; drop PDFs, images, HTML reports, or documents (up to 50 MB each) into your private <strong>Daily Notes OS/Files</strong> folder.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <UploadIcon size={13} />
              <span>Upload First File</span>
            </button>
          </div>
        ) : layout === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredFiles.map((file) => {
              const badge = getDriveBadge(file);
              return (
                <div
                  key={file.id}
                  className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-3.5 flex flex-col gap-2.5 hover:border-emerald-400/70 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold tracking-wide ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {formatByteSize(file.size)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate"
                      title={file.name}
                    >
                      {file.name}
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">
                      {file.modifiedTime
                        ? new Date(file.modifiedTime).toLocaleDateString('en-GB')
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 pt-1 border-t border-zinc-100 dark:border-zinc-800/80 mt-auto">
                    {canPreviewFile(file) && (
                      <button
                        type="button"
                        onClick={() => void handlePreview(file)}
                        disabled={previewLoadingId === file.id}
                        title="Preview"
                        className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <EyeIcon size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDownload(file)}
                      title="Download"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-emerald-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <DownloadIcon size={13} />
                    </button>
                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in Google Drive"
                        className="p-1.5 rounded-md text-zinc-500 hover:text-sky-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <ExternalLinkIcon size={13} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCreateNoteLink(file)}
                      title="Create Note Link"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <FileTextIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(file)}
                      title="Delete from Google Drive"
                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 ml-auto"
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {filteredFiles.map((file) => {
              const badge = getDriveBadge(file);
              return (
                <div
                  key={file.id}
                  className="px-4 py-2.5 flex items-center gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                >
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                  <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate flex-1 min-w-0">
                    {file.name}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 shrink-0 hidden sm:inline">
                    {formatByteSize(file.size)}
                  </span>
                  <span className="text-[11px] text-zinc-400 shrink-0 hidden md:inline">
                    {file.modifiedTime
                      ? new Date(file.modifiedTime).toLocaleDateString('en-GB')
                      : ''}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {canPreviewFile(file) && (
                      <button
                        type="button"
                        onClick={() => void handlePreview(file)}
                        disabled={previewLoadingId === file.id}
                        title="Preview"
                        className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <EyeIcon size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDownload(file)}
                      title="Download"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-emerald-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <DownloadIcon size={13} />
                    </button>
                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in Google Drive"
                        className="p-1.5 rounded-md text-zinc-500 hover:text-sky-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <ExternalLinkIcon size={13} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCreateNoteLink(file)}
                      title="Create Note Link"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <FileTextIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(file)}
                      title="Delete from Google Drive"
                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Secure Blob Preview Modal */}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => {
            URL.revokeObjectURL(preview.objectUrl);
            setPreview(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {preview.file.name}
                </div>
                <div className="text-[10px] text-zinc-400">
                  Google Drive · {formatByteSize(preview.file.size)}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownload(preview.file)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <DownloadIcon size={12} />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(preview.objectUrl);
                    setPreview(null);
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <XIcon size={15} />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-4 flex items-center justify-center bg-zinc-50 dark:bg-[#0f1117]">
              {preview.file.mimeType.startsWith('image/') ? (
                <img
                  src={preview.objectUrl}
                  alt={preview.file.name}
                  className="max-w-full max-h-[75vh] rounded-lg object-contain"
                />
              ) : (
                <iframe
                  src={preview.objectUrl}
                  title={preview.file.name}
                  className="w-full h-[75vh] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
