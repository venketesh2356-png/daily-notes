import { useRef, useState } from 'react';
import { useEscape } from '../../hooks/useEscape';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { authApi } from '../../api/auth';
import { notesApi } from '../../api/notes';
import type { Folder, Tag } from '../../types';
import {
  DEFAULT_MAX_HTML_BYTES,
  extractHtmlTitle,
  formatByteSize,
  htmlToMarkdown,
  wrapHtmlDocument,
} from '../../utils/htmlImport';
import {
  CheckIcon,
  FileTextIcon,
  GlobeIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from '../ui/Icons';

interface QueuedHtmlFile {
  id: string;
  file: File;
  title: string;
  rawHtml: string;
  sizeBytes: number;
  status: 'ready' | 'too_large' | 'importing' | 'done' | 'error';
  error?: string;
}

interface ImportHtmlModalProps {
  open: boolean;
  folders: Folder[];
  tags: Tag[];
  onClose: () => void;
  onCreateFolder: (data: {
    name: string;
    icon: string;
    color: string;
  }) => Promise<Folder>;
  onImportComplete: (
    firstCreatedId: number | null,
    mode: 'preserve' | 'convert'
  ) => Promise<void>;
}

export default function ImportHtmlModal({
  open,
  folders,
  tags,
  onClose,
  onCreateFolder,
  onImportComplete,
}: ImportHtmlModalProps) {
  const [queue, setQueue] = useState<QueuedHtmlFile[]>([]);
  const [importMode, setImportMode] = useState<'preserve' | 'convert'>('preserve');
  const [selectedFolderId, setSelectedFolderId] = useState<number | ''>('');
  const [selectedTagId, setSelectedTagId] = useState<number | ''>('');
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { data: usage } = useQuery({
    queryKey: ['auth', 'usage'],
    queryFn: () => authApi.getUsage(),
    enabled: open,
  });
  const maxHtmlBytes = usage?.maxFileSizeBytes ?? DEFAULT_MAX_HTML_BYTES;

  useEscape(() => {
    if (!importing) onClose();
  }, open);

  if (!open) return null;

  const addFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) =>
      /\.(html?|HTML?)$/.test(f.name) || f.type === 'text/html'
    );

    if (files.length === 0) {
      toast.error('Please select .html or .htm files');
      return;
    }

    const parsed: QueuedHtmlFile[] = [];
    for (const file of files) {
      const rawHtml = await file.text();
      const sizeBytes = new Blob([rawHtml]).size;
      const tooLarge = new Blob([wrapHtmlDocument(rawHtml)]).size > maxHtmlBytes;
      parsed.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        title: extractHtmlTitle(rawHtml, file.name),
        rawHtml,
        sizeBytes,
        status: tooLarge ? 'too_large' : 'ready',
        error: tooLarge
          ? `Exceeds ${formatByteSize(maxHtmlBytes)} per-file limit`
          : undefined,
      });
    }

    setQueue((prev) => [...prev, ...parsed]);
  };

  const handleQuickCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      const created = await onCreateFolder({
        name: newFolderName.trim(),
        icon: '🌐',
        color: '#0ea5e9',
      });
      setSelectedFolderId(created.id);
      setNewFolderName('');
      setShowNewFolder(false);
    } catch {
      toast.error('Notebook already exists or invalid');
    }
  };

  const readyItems = queue.filter((q) => q.status === 'ready');
  const doneCount = queue.filter((q) => q.status === 'done').length;

  const handleStartImport = async () => {
    if (readyItems.length === 0 || importing) return;
    setImporting(true);

    let firstCreatedId: number | null = null;
    let successCount = 0;
    let failCount = 0;

    const folderId = selectedFolderId === '' ? null : Number(selectedFolderId);
    const tagIds = selectedTagId === '' ? [] : [Number(selectedTagId)];

    const itemsToProcess = [...readyItems];
    const concurrency = 2;
    let cursor = 0;

    const worker = async () => {
      while (cursor < itemsToProcess.length) {
        const current = itemsToProcess[cursor];
        cursor += 1;

        setQueue((prev) =>
          prev.map((q) =>
            q.id === current.id ? { ...q, status: 'importing' } : q
          )
        );

        try {
          const content =
            importMode === 'preserve'
              ? wrapHtmlDocument(current.rawHtml)
              : htmlToMarkdown(current.rawHtml);

          const created = await notesApi.createNote({
            title: current.title,
            content,
            icon: importMode === 'preserve' ? '🌐' : '📝',
            folderId,
            tagIds,
            noteDate: new Date().toISOString(),
          });

          if (firstCreatedId === null) {
            firstCreatedId = created.id;
          }
          successCount += 1;

          setQueue((prev) =>
            prev.map((q) => (q.id === current.id ? { ...q, status: 'done' } : q))
          );
        } catch (err) {
          failCount += 1;
          const msg =
            err instanceof Error ? err.message : 'Failed to import file';
          setQueue((prev) =>
            prev.map((q) =>
              q.id === current.id ? { ...q, status: 'error', error: msg } : q
            )
          );
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, itemsToProcess.length) }, () =>
        worker()
      )
    );

    setImporting(false);
    await onImportComplete(firstCreatedId, importMode);

    if (successCount > 0) {
      toast.success(
        `Imported ${successCount} HTML ${
          successCount === 1 ? 'file' : 'files'
        }${failCount > 0 ? ` (${failCount} failed)` : ''}`
      );
    } else {
      toast.error('Import failed for selected files');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={() => {
        if (!importing) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Bulk Import HTML Files
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Save dashboards, reports, or web pages directly to your HTML Files tab (up to{' '}
              {formatByteSize(maxHtmlBytes)} per file)
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            <XIcon size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files.length > 0) {
                void addFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
                : 'border-zinc-300 dark:border-zinc-700 hover:border-indigo-400 bg-zinc-50/50 dark:bg-[#0f1117]/60'
            }`}
          >
            <UploadIcon size={24} className="mx-auto text-indigo-500 mb-2" />
            <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
              Drop your `.html` / `.htm` files here, or click to browse
            </div>
            <div className="text-xs text-zinc-400 mt-1">
              You can select dozens or hundreds of files at once
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".html,.htm,text/html"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void addFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
          </div>

          {/* Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Save Mode
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setImportMode('preserve')}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                    importMode === 'preserve'
                      ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <GlobeIcon size={13} />
                  <span>Keep Exact HTML</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('convert')}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                    importMode === 'convert'
                      ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <FileTextIcon size={13} />
                  <span>Convert to Note</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Target Notebook
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewFolder((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <PlusIcon size={11} />
                  <span>New Notebook</span>
                </button>
              </div>

              {showNewFolder ? (
                <form onSubmit={handleQuickCreateFolder} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="e.g. HTML Vault"
                    autoFocus
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                  >
                    Create
                  </button>
                </form>
              ) : (
                <select
                  value={selectedFolderId}
                  onChange={(e) =>
                    setSelectedFolderId(
                      e.target.value ? Number(e.target.value) : ''
                    )
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1117] text-zinc-800 dark:text-zinc-100 focus:outline-none"
                >
                  <option value="">Unfiled</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.icon} {f.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {tags.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Assign Tag (Optional)
              </label>
              <select
                value={selectedTagId}
                onChange={(e) =>
                  setSelectedTagId(e.target.value ? Number(e.target.value) : '')
                }
                className="w-full sm:w-64 px-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1117] text-zinc-800 dark:text-zinc-100 focus:outline-none"
              >
                <option value="">No tag</option>
                {tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    #{t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Queue List */}
          {queue.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                  Selected Files ({queue.length})
                  {doneCount > 0 ? ` · ${doneCount} saved` : ''}
                </span>
                {!importing && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="text-zinc-400 hover:text-rose-500"
                  >
                    Clear list
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800 divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-800 dark:text-zinc-100 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {item.file.name} · {formatByteSize(item.sizeBytes)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === 'ready' && (
                        <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[10px]">
                          Ready
                        </span>
                      )}
                      {item.status === 'importing' && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 text-[10px]">
                          Saving...
                        </span>
                      )}
                      {item.status === 'done' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[10px]">
                          <CheckIcon size={10} />
                          <span>Saved</span>
                        </span>
                      )}
                      {(item.status === 'too_large' || item.status === 'error') && (
                        <span
                          title={item.error}
                          className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[10px]"
                        >
                          {item.status === 'too_large'
                            ? `> ${formatByteSize(maxHtmlBytes)}`
                            : 'Error'}
                        </span>
                      )}

                      {!importing && item.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() =>
                            setQueue((prev) => prev.filter((q) => q.id !== item.id))
                          }
                          className="text-zinc-400 hover:text-rose-500"
                        >
                          <TrashIcon size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0 bg-zinc-50/50 dark:bg-[#13151d]">
          <span className="text-[11px] text-zinc-400">
            {readyItems.length} {readyItems.length === 1 ? 'file' : 'files'} ready to import
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              {doneCount > 0 && readyItems.length === 0 ? 'Done' : 'Cancel'}
            </button>
            {readyItems.length > 0 && (
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleStartImport()}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium disabled:opacity-50"
              >
                {importing
                  ? 'Importing...'
                  : `Import ${readyItems.length} ${
                      readyItems.length === 1 ? 'File' : 'Files'
                    }`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
