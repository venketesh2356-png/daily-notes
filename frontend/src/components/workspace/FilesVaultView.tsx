import { useMemo, useRef, useState, type DragEvent } from 'react';
import { useEscape } from '../../hooks/useEscape';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  FILE_CATEGORIES,
  filesApi,
  isImageMime,
  isPdfMime,
  MAX_FREE_CLOUD_FILE_BYTES,
  type CloudFile,
} from '../../api/files';
import { formatByteSize } from '../../utils/htmlImport';
import { isDriveConnected } from '../../utils/googleDrive';
import { ToolGuideButton } from '../ui/ToolGuide';
import GoogleDriveFilesPane from './GoogleDriveFilesPane';
import {
  CloudIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  ExternalLinkIcon,
  EyeIcon,
  FileTextIcon,
  GridIcon,
  LayoutListIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from '../ui/Icons';
import MobileMenuButton from '../ui/MobileMenuButton';

interface FilesVaultViewProps {
  onSaveToNote: (title: string, content: string) => Promise<void>;
}

const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  FILE_CATEGORIES.map((c) => [c.id, c.label])
);

function getFileBadge(file: CloudFile): { label: string; className: string } {
  const mime = file.contentType.toLowerCase();
  const ext = file.name.split('.').pop()?.toUpperCase() || '';
  if (mime === 'application/pdf') {
    return {
      label: 'PDF',
      className:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    };
  }
  if (mime.includes('sheet') || mime.includes('excel') || mime === 'text/csv') {
    return {
      label: ext || 'XLS',
      className:
        'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60',
    };
  }
  if (mime.includes('presentation') || mime.includes('powerpoint')) {
    return {
      label: ext || 'PPT',
      className:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60',
    };
  }
  if (mime === 'application/zip') {
    return {
      label: 'ZIP',
      className:
        'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/60',
    };
  }
  if (mime.includes('word') || mime.startsWith('text/') || mime === 'application/json') {
    return {
      label: ext || 'DOC',
      className:
        'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60',
    };
  }
  return {
    label: ext || 'FILE',
    className:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  };
}

export default function FilesVaultView({ onSaveToNote }: FilesVaultViewProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [storageTab, setStorageTab] = useState<'r2' | 'gdrive'>('r2');
  const [driveConnected, setDriveConnected] = useState<boolean>(() =>
    isDriveConnected()
  );
  const [search, setSearch] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [uploadCategory, setUploadCategory] = useState<string>('auto');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const [previewFile, setPreviewFile] = useState<CloudFile | null>(null);
  const [editingFile, setEditingFile] = useState<CloudFile | null>(null);
  useEscape(() => setPreviewFile(null), previewFile !== null);
  useEscape(() => setEditingFile(null), editingFile !== null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('general');
  const [savingEdit, setSavingEdit] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['cloud-files'],
    queryFn: () => filesApi.listFiles(),
  });

  const allFiles = useMemo(() => data?.files ?? [], [data?.files]);
  const totalBytes = data?.totalBytes ?? 0;
  const maxFileSizeBytes = data?.maxFileSizeBytes ?? MAX_FREE_CLOUD_FILE_BYTES;
  const maxFileLimitLabel = `${Math.round((maxFileSizeBytes / (1024 * 1024)) * 10) / 10} MB`;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allFiles.length };
    for (const f of allFiles) {
      counts[f.category] = (counts[f.category] ?? 0) + 1;
    }
    return counts;
  }, [allFiles]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allFiles.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allFiles, categoryFilter, search]);

  const invalidateFilesAndUsage = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['cloud-files'] }),
      queryClient.invalidateQueries({ queryKey: ['auth', 'usage'] }),
    ]);
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    let successCount = 0;
    let savedBytes = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadStatus(`Optimizing & uploading ${i + 1}/${files.length}: ${file.name}`);
        try {
          const { compression } = await filesApi.uploadFileWithStats(
            file,
            uploadCategory === 'auto' ? undefined : uploadCategory,
            maxFileSizeBytes
          );
          if (compression.wasCompressed) {
            savedBytes += Math.max(
              0,
              compression.originalBytes - compression.compressedBytes
            );
          }
          successCount++;
        } catch (err: unknown) {
          const msg =
            err instanceof Error ? err.message : `Failed to upload ${file.name}`;
          toast.error(msg);
        }
      }
      if (successCount > 0) {
        const savedSuffix =
          savedBytes > 0 ? ` (saved ${formatByteSize(savedBytes)} via WebP)` : '';
        toast.success(
          successCount === 1
            ? `Uploaded 1 file to Cloud Files${savedSuffix}`
            : `Uploaded ${successCount} files to Cloud Files${savedSuffix}`
        );
        await invalidateFilesAndUsage();
      }
    } finally {
      setUploading(false);
      setUploadStatus(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  };

  const handleCopyUrl = async (file: CloudFile) => {
    try {
      await navigator.clipboard.writeText(file.sendUrl);
      toast.success('Link copied. Anyone who has it can open this file for 7 days.');
    } catch {
      toast.error('Failed to copy link');
    }
  };

  const handleCreateNoteFromFile = async (file: CloudFile) => {
    const md = isImageMime(file.contentType)
      ? `![${file.name}](${file.publicUrl})\n\n*Uploaded file (${formatByteSize(file.sizeBytes)})*`
      : `### Attachment\n\n[📄 ${file.name}](${file.publicUrl})\n\n- **Type:** ${file.contentType}\n- **Size:** ${formatByteSize(file.sizeBytes)}\n- **Download:** [Save locally](${file.publicUrl}?download=1)`;
    const title = file.name.replace(/\.[^.]+$/, '') || file.name;
    await onSaveToNote(title, md);
  };

  const openEditModal = (file: CloudFile) => {
    setEditingFile(file);
    setEditName(file.name);
    setEditCategory(file.category);
  };

  const handleSaveEdit = async () => {
    if (!editingFile || !editName.trim()) return;
    setSavingEdit(true);
    try {
      await filesApi.updateFile(editingFile.id, {
        name: editName.trim(),
        category: editCategory,
      });
      await invalidateFilesAndUsage();
      toast.success('File updated');
      setEditingFile(null);
    } catch {
      toast.error('Failed to update file');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteFile = async (file: CloudFile) => {
    const confirmed = window.confirm(
      `Permanently delete "${file.name}"? Any notes linking to it will stop showing this file.`
    );
    if (!confirmed) return;
    try {
      await filesApi.deleteFile(file.id);
      if (previewFile?.id === file.id) setPreviewFile(null);
      await invalidateFilesAndUsage();
      toast.success('File deleted & storage freed');
    } catch {
      toast.error('Failed to delete file');
    }
  };

  const canPreview = (file: CloudFile) =>
    isImageMime(file.contentType) || isPdfMime(file.contentType);

  return (
    <div
      className="flex-1 min-w-0 h-full flex flex-col bg-[#f8f9fb] dark:bg-[#0f1117] relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Drag Overlay (R2 tab only) */}
      {storageTab === 'r2' && dragging && (
        <div className="absolute inset-0 z-40 bg-indigo-600/15 dark:bg-indigo-500/20 backdrop-blur-xs border-2 border-dashed border-indigo-500 flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-white dark:bg-[#161922] px-8 py-6 shadow-2xl text-center space-y-2 border border-indigo-200 dark:border-indigo-800">
            <CloudIcon size={32} className="mx-auto text-indigo-600 dark:text-indigo-400" />
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop files to upload to Cloud Files
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              PDFs, images, docs, sheets, CSV, JSON, ZIP (max {maxFileLimitLabel} each · images auto-compressed to WebP)
            </div>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="px-4 sm:px-6 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <MobileMenuButton />
          <div className="w-9 h-9 rounded-xl bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <CloudIcon size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                Cloud Files & PDF Vault
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums shrink-0">
                {allFiles.length} {allFiles.length === 1 ? 'file' : 'files'} ·{' '}
                {formatByteSize(totalBytes)}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              Stored safely on Cloudflare R2 · Max {maxFileLimitLabel} per file · Images auto-compressed to WebP
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToolGuideButton guideId="cloud-files" />
          <div className="relative">
            <SearchIcon
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files..."
              className="pl-8 pr-3 py-1.5 w-40 sm:w-48 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setLayout('grid')}
              title="Grid view"
              className={`p-1.5 rounded-md ${
                layout === 'grid'
                  ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <GridIcon size={13} />
            </button>
            <button
              type="button"
              onClick={() => setLayout('list')}
              title="List view"
              className={`p-1.5 rounded-md ${
                layout === 'list'
                  ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <LayoutListIcon size={13} />
            </button>
          </div>

          <select
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value)}
            title="Upload category"
            className={`${
              storageTab === 'gdrive' ? 'hidden' : ''
            } px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-800 dark:text-zinc-200`}
          >
            <option value="auto">Auto category</option>
            {FILE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleUploadFiles(e.target.files);
              }
            }}
          />
          {storageTab === 'r2' && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
            >
              <UploadIcon size={13} />
              <span>{uploading ? 'Uploading...' : 'Upload Files'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Storage Provider Switcher */}
      <div className="px-4 sm:px-6 py-2 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center p-0.5 rounded-xl bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setStorageTab('r2')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              storageTab === 'r2'
                ? 'bg-white dark:bg-[#232736] text-indigo-700 dark:text-indigo-300 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <span>Cloudflare R2</span>
            <span className="text-[10px] font-mono opacity-75">
              {formatByteSize(totalBytes)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setStorageTab('gdrive')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              storageTab === 'gdrive'
                ? 'bg-white dark:bg-[#232736] text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            {driveConnected && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            )}
            <span>My Google Drive (15 GB Free)</span>
          </button>
        </div>

        {storageTab === 'r2' && totalBytes > 10 * 1024 * 1024 && (
          <button
            type="button"
            onClick={() => setStorageTab('gdrive')}
            className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Need more space? Switch to My Google Drive (15 GB free) →
          </button>
        )}
      </div>

      {storageTab === 'gdrive' ? (
        <GoogleDriveFilesPane
          search={search}
          layout={layout}
          onSaveToNote={onSaveToNote}
          onConnectionChange={setDriveConnected}
        />
      ) : (
        <>
      {/* Upload progress bar */}
      {uploadStatus && (
        <div className="px-6 py-2 bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-200/80 dark:border-indigo-900/60 text-xs font-medium text-indigo-700 dark:text-indigo-300 shrink-0">
          {uploadStatus}
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-white/70 dark:bg-[#13151d]/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
        {[{ id: 'all', label: 'All' }, ...FILE_CATEGORIES].map((cat) => {
          const count = categoryCounts[cat.id] ?? 0;
          const active = categoryFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`text-[10px] tabular-nums ${
                  active ? 'text-indigo-100' : 'text-zinc-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {isLoading ? (
          <div className="py-16 text-center text-xs text-zinc-400">
            Loading cloud files...
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="max-w-lg mx-auto my-8 rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
              <CloudIcon size={24} />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {allFiles.length === 0
                  ? 'Your Cloud Files Vault is Empty'
                  : 'No matching files found'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {allFiles.length === 0
                  ? 'Drag and drop PDFs, invoices, receipts, images, Word/Excel files, or ZIP archives here to store them securely on Cloudflare R2.'
                  : 'Try clearing your search or switching category filter.'}
              </p>
            </div>
            {allFiles.length === 0 && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <UploadIcon size={13} />
                <span>Upload Your First File</span>
              </button>
            )}
          </div>
        ) : layout === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredFiles.map((file) => {
              const badge = getFileBadge(file);
              const isImg = isImageMime(file.contentType);
              return (
                <div
                  key={file.id}
                  className="group rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] overflow-hidden flex flex-col hover:border-indigo-300 dark:hover:border-indigo-700/70 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() =>
                      canPreview(file)
                        ? setPreviewFile(file)
                        : window.open(`${file.viewUrl}&download=1`, '_blank', 'noopener,noreferrer')
                    }
                    className="h-36 w-full bg-zinc-50 dark:bg-[#0f1117] flex items-center justify-center overflow-hidden border-b border-zinc-100 dark:border-zinc-800/70 relative"
                  >
                    {isImg ? (
                      <img
                        src={file.viewUrl}
                        alt={file.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-lg border text-xs font-bold tracking-wide ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {canPreview(file) ? 'Click to preview' : 'Click to download'}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="p-3 flex-1 flex flex-col gap-2">
                    <div className="min-w-0">
                      <div
                        title={file.name}
                        className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate"
                      >
                        {file.name}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-zinc-400 tabular-nums">
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium">
                          {CATEGORY_LABELS[file.category] || file.category}
                        </span>
                        <span>{formatByteSize(file.sizeBytes)}</span>
                        <span>· {new Date(file.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="mt-auto pt-2 border-t border-zinc-100 dark:border-zinc-800/70 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        {canPreview(file) && (
                          <button
                            type="button"
                            onClick={() => setPreviewFile(file)}
                            title="Preview"
                            className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            <EyeIcon size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(file)}
                          title="Copy a link that works for 7 days"
                          className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <CopyIcon size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCreateNoteFromFile(file)}
                          title="Create note with this file"
                          className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <FileTextIcon size={13} />
                        </button>
                        <a
                          href={`${file.viewUrl}&download=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Download file"
                          className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <DownloadIcon size={13} />
                        </a>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(file)}
                          title="Rename or move category"
                          className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <EditIcon size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFile(file)}
                          title="Delete permanently"
                          className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <TrashIcon size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-hidden">
            {filteredFiles.map((file) => {
              const badge = getFileBadge(file);
              const isImg = isImageMime(file.contentType);
              return (
                <div
                  key={file.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-[#1c2030] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        canPreview(file)
                          ? setPreviewFile(file)
                          : window.open(`${file.viewUrl}&download=1`, '_blank', 'noopener,noreferrer')
                      }
                      className="w-9 h-9 rounded-lg overflow-hidden bg-zinc-100 dark:bg-[#0f1117] flex items-center justify-center shrink-0 border border-zinc-200/70 dark:border-zinc-700/70"
                    >
                      {isImg ? (
                        <img
                          src={file.viewUrl}
                          alt={file.name}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[9px] font-bold text-zinc-600 dark:text-zinc-300">
                          {badge.label}
                        </span>
                      )}
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 flex items-center gap-2 tabular-nums">
                        <span>{CATEGORY_LABELS[file.category] || file.category}</span>
                        <span>· {formatByteSize(file.sizeBytes)}</span>
                        <span className="hidden sm:inline">
                          · {new Date(file.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {canPreview(file) && (
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        title="Preview"
                        className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <EyeIcon size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(file)}
                      title="Copy a link that works for 7 days"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <CopyIcon size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateNoteFromFile(file)}
                      title="Create note with this file"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <FileTextIcon size={14} />
                    </button>
                    <a
                      href={`${file.viewUrl}&download=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Download"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <DownloadIcon size={14} />
                    </a>
                    <button
                      type="button"
                      onClick={() => openEditModal(file)}
                      title="Rename / Category"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <EditIcon size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteFile(file)}
                      title="Delete permanently"
                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preview Modal (Images & Inline PDFs) */}
      {previewFile && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col p-4 sm:p-6"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-5xl h-full max-h-[90vh] m-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {previewFile.name}
                </div>
                <div className="text-[11px] text-zinc-400 tabular-nums">
                  {CATEGORY_LABELS[previewFile.category] || previewFile.category} ·{' '}
                  {formatByteSize(previewFile.sizeBytes)}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={previewFile.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open in new tab"
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <ExternalLinkIcon size={14} />
                </a>
                <a
                  href={`${previewFile.viewUrl}&download=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Download"
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <DownloadIcon size={14} />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <XIcon size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-zinc-100 dark:bg-[#0b0d12] flex items-center justify-center overflow-auto">
              {isImageMime(previewFile.contentType) ? (
                <img
                  src={previewFile.viewUrl}
                  alt={previewFile.name}
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <iframe
                  src={previewFile.viewUrl}
                  title={previewFile.name}
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rename / Move Category Modal */}
      {editingFile && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingFile(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Edit File Details
              </h2>
              <button
                type="button"
                onClick={() => setEditingFile(null)}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <XIcon size={15} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                >
                  {FILE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingFile(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                disabled={savingEdit || !editName.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
