import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { filesApi } from '../../api/files';
import { uploadsApi } from '../../api/uploads';
import { useCloudModule } from '../../hooks/useCloudModule';
import type { Folder, NavView, Note } from '../../types';
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_KANBAN_TASKS,
  type BookmarkItem,
  type KanbanPriority,
  type KanbanTask,
} from '../../types/workspace';
import { wrapHtmlDocument } from '../../utils/htmlImport';
import {
  clearPendingShare,
  type PendingSharePayload,
  type SharedFileItem,
} from '../../utils/shareTarget';
import {
  BookmarkIcon,
  CalendarIcon,
  CloudIcon,
  FileTextIcon,
  GlobeIcon,
  ImageIcon,
  KanbanIcon,
  Link2Icon,
  ShareIcon,
  XIcon,
} from '../ui/Icons';

type ShareDestination = 'note' | 'today' | 'bookmark' | 'task' | 'html' | 'file';

interface ShareCaptureModalProps {
  payload: PendingSharePayload;
  folders: Folder[];
  todayNotes: Note[];
  onCreateNoteFromShare: (data: {
    title: string;
    content: string;
    folderId: number | null;
    icon?: string;
    isHtml?: boolean;
  }) => Promise<void>;
  onAppendToTodayJournal: (markdownChunk: string) => Promise<void>;
  onNavigateView: (view: NavView) => void;
  onClose: () => void;
}

const BOOKMARK_CATEGORIES = [
  'Article',
  'Video',
  'Research',
  'Tool',
  'General',
] as const;

const TASK_PRIORITIES: Array<{ id: KanbanPriority; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'urgent', label: 'Urgent' },
];

function isHtmlFile(item: SharedFileItem): boolean {
  const lowerName = item.name.toLowerCase();
  const lowerType = item.type.toLowerCase();
  return (
    lowerType === 'text/html' ||
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm')
  );
}

function isTextFile(item: SharedFileItem): boolean {
  const lowerName = item.name.toLowerCase();
  const lowerType = item.type.toLowerCase();
  return (
    lowerType.startsWith('text/plain') ||
    lowerType.startsWith('text/markdown') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.txt')
  );
}

function isImageFile(item: SharedFileItem): boolean {
  return item.type.toLowerCase().startsWith('image/');
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function pickInitialDestination(payload: PendingSharePayload): ShareDestination {
  if (payload.files.some(isHtmlFile)) return 'html';
  if (
    payload.files.length > 0 &&
    payload.files.some((f) => !isImageFile(f) && !isTextFile(f))
  ) {
    return 'file';
  }
  if (payload.url && payload.files.length === 0 && payload.text.length < 180) {
    return 'bookmark';
  }
  return 'note';
}

export default function ShareCaptureModal({
  payload,
  folders,
  todayNotes,
  onCreateNoteFromShare,
  onAppendToTodayJournal,
  onNavigateView,
  onClose,
}: ShareCaptureModalProps) {
  const [title, setTitle] = useState(payload.title);
  const [url, setUrl] = useState(payload.url);
  const [text, setText] = useState(payload.text);
  const [files, setFiles] = useState<SharedFileItem[]>(payload.files);
  const [destination, setDestination] = useState<ShareDestination>(() =>
    pickInitialDestination(payload)
  );
  const [folderId, setFolderId] = useState<number | null>(null);
  const [bookmarkCategory, setBookmarkCategory] =
    useState<(typeof BOOKMARK_CATEGORIES)[number]>('Article');
  const [taskPriority, setTaskPriority] = useState<KanbanPriority>('medium');
  const [submitting, setSubmitting] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<number, string>>({});

  const { data: bookmarks, setData: setBookmarks } = useCloudModule<
    BookmarkItem[]
  >('bookmarks', DEFAULT_BOOKMARKS);
  const { data: kanbanTasks, setData: setKanbanTasks } = useCloudModule<
    KanbanTask[]
  >('kanban', DEFAULT_KANBAN_TASKS);

  const hasHtmlFile = useMemo(() => files.some(isHtmlFile), [files]);
  const hasAnyFile = files.length > 0;

  // Create and revoke object URLs for attached image thumbnails cleanly
  useEffect(() => {
    const created: Record<number, string> = {};
    const toRevoke: string[] = [];
    files.forEach((item, idx) => {
      if (isImageFile(item)) {
        const objUrl = URL.createObjectURL(item.file);
        created[idx] = objUrl;
        toRevoke.push(objUrl);
      }
    });
    const raf = window.requestAnimationFrame(() => {
      setPreviewUrls(created);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      for (const u of toRevoke) {
        URL.revokeObjectURL(u);
      }
    };
  }, [files]);

  // Escape closes modal cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        void clearPendingShare();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const handleDismiss = () => {
    if (submitting) return;
    void clearPendingShare();
    onClose();
  };

  const buildNoteBody = async (): Promise<string> => {
    const parts: string[] = [];
    const cleanUrl = url.trim();
    const cleanText = text.trim();

    if (cleanUrl) {
      const label = title.trim() || cleanUrl;
      parts.push(`🔗 [${label}](${cleanUrl})`);
    }
    if (cleanText) {
      parts.push(cleanText);
    }

    for (const item of files) {
      if (isImageFile(item)) {
        setStatusText(`Uploading ${item.name}...`);
        const publicUrl = await uploadsApi.uploadFile(item.file);
        const alt = item.name.replace(/\.[^.]+$/, '') || 'shared image';
        parts.push(`![${alt}](${publicUrl})`);
      } else if (isTextFile(item)) {
        const content = await item.file.text();
        parts.push(`### ${item.name}\n\n${content.trim()}`);
      } else if (!isHtmlFile(item)) {
        setStatusText(`Uploading ${item.name}...`);
        const uploaded = await filesApi.uploadFile(item.file);
        parts.push(`📎 [${item.name}](${uploaded.publicUrl})`);
      }
    }

    return parts.join('\n\n').trim();
  };

  const handleSave = async () => {
    if (submitting) return;
    setSubmitting(true);
    setStatusText(null);
    const cleanTitle = title.trim() || 'Shared Clip';
    const cleanUrl = url.trim();
    const cleanText = text.trim();

    try {
      if (destination === 'note') {
        const body = await buildNoteBody();
        await onCreateNoteFromShare({
          title: cleanTitle,
          content: body || '',
          folderId,
          icon: '📲',
        });
      } else if (destination === 'today') {
        const body = await buildNoteBody();
        const timeStr = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        const chunk = `### 📲 Shared (${timeStr}) — ${cleanTitle}\n\n${body || '(Empty clip)'}`;
        await onAppendToTodayJournal(chunk);
      } else if (destination === 'bookmark') {
        const targetUrl = cleanUrl || 'https://daily-notes-os.pages.dev';
        const item: BookmarkItem = {
          id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          url: targetUrl,
          category: bookmarkCategory,
          notes: cleanText || undefined,
          createdAt: new Date().toISOString(),
          status: 'unread',
        };
        setBookmarks([item, ...bookmarks]);
        toast.success('Saved to Read-Later Bookmarks!');
        onNavigateView('study');
      } else if (destination === 'task') {
        const taskTitle = cleanUrl
          ? `${cleanTitle} — ${cleanUrl}`
          : cleanText
            ? `${cleanTitle}: ${cleanText.slice(0, 120)}`
            : cleanTitle;
        const nextTask: KanbanTask = {
          id: `kt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: taskTitle.slice(0, 220),
          column: 'todo',
          priority: taskPriority,
          tag: 'Shared',
          createdAt: new Date().toISOString(),
        };
        setKanbanTasks([nextTask, ...kanbanTasks]);
        toast.success('Added to Kanban Task Board!');
        onNavigateView('board');
      } else if (destination === 'html') {
        const htmlItem = files.find(isHtmlFile);
        if (!htmlItem) {
          toast.error('No HTML file attached.');
          setSubmitting(false);
          return;
        }
        const rawHtml = await htmlItem.file.text();
        await onCreateNoteFromShare({
          title: cleanTitle,
          content: wrapHtmlDocument(rawHtml),
          folderId,
          icon: '🌐',
          isHtml: true,
        });
      } else if (destination === 'file') {
        if (files.length === 0) {
          toast.error('No files attached.');
          setSubmitting(false);
          return;
        }
        for (let i = 0; i < files.length; i++) {
          setStatusText(
            `Uploading ${i + 1}/${files.length}: ${files[i].name}...`
          );
          await filesApi.uploadFile(files[i].file);
        }
        toast.success(
          `Uploaded ${files.length} ${files.length === 1 ? 'file' : 'files'} to Cloud Files!`
        );
        onNavigateView('files');
      }

      await clearPendingShare();
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to save shared content';
      toast.error(msg);
    } finally {
      setSubmitting(false);
      setStatusText(null);
    }
  };

  const destinationTabs: Array<{
    id: ShareDestination;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
  }> = [
    {
      id: 'note',
      label: 'New Note',
      icon: <FileTextIcon size={13} />,
      visible: true,
    },
    {
      id: 'today',
      label: "Today's Journal",
      icon: <CalendarIcon size={13} />,
      visible: true,
    },
    {
      id: 'bookmark',
      label: 'Read-Later',
      icon: <BookmarkIcon size={13} />,
      visible: true,
    },
    {
      id: 'task',
      label: 'Kanban Task',
      icon: <KanbanIcon size={13} />,
      visible: true,
    },
    {
      id: 'html',
      label: 'HTML Library',
      icon: <GlobeIcon size={13} />,
      visible: hasHtmlFile,
    },
    {
      id: 'file',
      label: 'Cloud Files',
      icon: <CloudIcon size={13} />,
      visible: hasAnyFile,
    },
  ];

  const saveLabel =
    destination === 'note'
      ? 'Save as New Note'
      : destination === 'today'
        ? todayNotes.length > 0
          ? "Append to Today's Journal"
          : "Create Today's Journal"
        : destination === 'bookmark'
          ? 'Save to Read-Later'
          : destination === 'task'
            ? 'Add to Task Board'
            : destination === 'html'
              ? 'Save to HTML Library'
              : 'Upload to Cloud Files';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6"
      onClick={handleDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Save Shared Content"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#11131a] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <ShareIcon size={15} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Share to Daily Notes
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Choose where to save your clipped link, text, or file
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleDismiss}
            aria-label="Close share capture"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
          >
            <XIcon size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Destination Picker */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Save Destination
            </label>
            <div className="flex flex-wrap gap-1.5">
              {destinationTabs
                .filter((t) => t.visible)
                .map((tab) => {
                  const active = destination === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDestination(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                        active
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 shadow-xs'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141720] text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Editable Title */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="Give this clip a title..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          {/* Editable URL */}
          {(destination !== 'file' || url) && (
            <div className="space-y-1">
              <label className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <Link2Icon size={11} />
                <span>Link URL (optional)</span>
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          )}

          {/* Shared Text / Notes */}
          {destination !== 'file' && destination !== 'html' && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Notes / Shared Text
              </label>
              <textarea
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Add commentary, highlights, or paste quoted text..."
                className="w-full px-3 py-2 text-xs leading-relaxed rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-y"
              />
            </div>
          )}

          {/* Destination-specific options */}
          {(destination === 'note' || destination === 'html') && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Notebook
              </label>
              <select
                value={folderId ?? ''}
                onChange={(e) =>
                  setFolderId(
                    e.target.value ? parseInt(e.target.value, 10) : null
                  )
                }
                className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none"
              >
                <option value="">Unfiled</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.icon} {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {destination === 'bookmark' && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Bookmark Category
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BOOKMARK_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBookmarkCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                      bookmarkCategory === cat
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {destination === 'task' && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Task Priority
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TASK_PRIORITIES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setTaskPriority(p.id)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                      taskPriority === p.id
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Attached Files */}
          {files.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Attached Files ({files.length})
              </div>
              <div className="space-y-1.5">
                {files.map((item, idx) => {
                  const thumb = previewUrls[idx];
                  return (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-center gap-2.5 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#141720]"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.name}
                          className="w-10 h-10 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 shrink-0">
                          {isImageFile(item) ? (
                            <ImageIcon size={16} />
                          ) : (
                            <FileTextIcon size={16} />
                          )}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-zinc-400 tabular-nums">
                          {formatFileSize(item.size)} ·{' '}
                          {item.type || 'application/octet-stream'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          setFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${item.name}`}
                        className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <XIcon size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
            {statusText || 'Images are auto-compressed to WebP before upload.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={handleDismiss}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              <ShareIcon size={12} />
              <span>{submitting ? 'Saving...' : saveLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
