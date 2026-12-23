import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { notesApi } from '../../api/notes';
import type { Note, NoteVersion } from '../../types';
import {
  decryptLockedNote,
  isEncryptedContent,
} from '../../utils/noteCrypto';
import {
  collapseEqualContext,
  computeLineDiff,
} from '../../utils/textDiff';
import MarkdownPreview from './MarkdownPreview';
import {
  CheckIcon,
  CopyIcon,
  HistoryIcon,
  LockIcon,
  PlusIcon,
  RotateCcwIcon,
  TrashIcon,
  XIcon,
} from '../ui/Icons';

type InspectorTab = 'diff' | 'preview' | 'raw';

interface NoteHistoryModalProps {
  noteId: number;
  currentTitle: string;
  currentContent: string;
  currentUpdatedAt: string;
  isEncryptedNote?: boolean;
  sessionPassphrase?: string | null;
  onFlushBeforeSnapshot?: () => Promise<void>;
  onRestored: (restoredNote: Note) => void;
  onClose: () => void;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function formatRelativeTime(iso: string, nowMs: number): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

export default function NoteHistoryModal({
  noteId,
  currentTitle,
  currentContent,
  currentUpdatedAt,
  isEncryptedNote = false,
  sessionPassphrase = null,
  onFlushBeforeSnapshot,
  onRestored,
  onClose,
}: NoteHistoryModalProps) {
  const isOfflineNote = noteId < 0;

  const [versions, setVersions] = useState<NoteVersion[]>([]);
  const [maxVersions, setMaxVersions] = useState(25);
  const [versionable, setVersionable] = useState(true);
  const [loading, setLoading] = useState(!isOfflineNote);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<'current' | number>('current');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('diff');
  const [changesOnly, setChangesOnly] = useState(true);
  const [checkpointLabel, setCheckpointLabel] = useState('');
  const [savingCheckpoint, setSavingCheckpoint] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [decryptedMap, setDecryptedMap] = useState<
    Record<number, { text: string; failed?: boolean }>
  >({});

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Initial fetch of version history + decrypt encrypted snapshots in memory
  useEffect(() => {
    if (isOfflineNote) return;
    let cancelled = false;

    notesApi
      .getNoteVersions(noteId)
      .then(async (res) => {
        if (cancelled) return;
        setVersions(res.versions);
        setMaxVersions(res.maxVersions);
        setVersionable(res.versionable);
        setNowMs(Date.now());
        if (res.versions.length > 0) {
          setSelectedId(res.versions[0].id);
          setInspectorTab('diff');
        } else {
          setSelectedId('current');
          setInspectorTab('preview');
        }
        setLoading(false);

        if (sessionPassphrase) {
          const updates: Record<number, { text: string; failed?: boolean }> = {};
          await Promise.all(
            res.versions.map(async (v) => {
              if (!isEncryptedContent(v.content)) return;
              try {
                const plain = await decryptLockedNote(
                  v.content,
                  sessionPassphrase
                );
                updates[v.id] = { text: plain.content };
              } catch {
                updates[v.id] = { text: '', failed: true };
              }
            })
          );
          if (!cancelled && Object.keys(updates).length > 0) {
            setDecryptedMap((prev) => ({ ...prev, ...updates }));
          }
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          (err as { response?: { data?: { error?: string } } })?.response?.data
            ?.error || 'Could not load version history.';
        setError(msg);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [noteId, isOfflineNote, sessionPassphrase]);

  const currentWordCount = useMemo(
    () => countWords(currentContent),
    [currentContent]
  );

  // Resolve plaintext (or encrypted placeholder) for any snapshot
  const versionMetaMap = useMemo(() => {
    const map = new Map<
      number,
      {
        text: string;
        encryptedLocked: boolean;
        wordCount: number;
        addedCount: number;
        removedCount: number;
        titleChanged: boolean;
      }
    >();

    for (const v of versions) {
      const isEnc = isEncryptedContent(v.content);
      const dec = decryptedMap[v.id];
      const encryptedLocked = isEnc && (!dec || Boolean(dec.failed));
      const text = isEnc ? (dec && !dec.failed ? dec.text : '') : v.content;
      const wordCount = encryptedLocked ? 0 : countWords(text);
      const titleChanged = v.title !== currentTitle;

      let addedCount = 0;
      let removedCount = 0;
      if (!encryptedLocked) {
        const d = computeLineDiff(text, currentContent);
        addedCount = d.addedCount;
        removedCount = d.removedCount;
      }

      map.set(v.id, {
        text,
        encryptedLocked,
        wordCount,
        addedCount,
        removedCount,
        titleChanged,
      });
    }
    return map;
  }, [versions, decryptedMap, currentContent, currentTitle]);

  const selectedVersion = useMemo(() => {
    if (selectedId === 'current') return null;
    return versions.find((v) => v.id === selectedId) ?? null;
  }, [selectedId, versions]);

  const selectedMeta = selectedVersion
    ? (versionMetaMap.get(selectedVersion.id) ?? null)
    : null;

  const activeDiff = useMemo(() => {
    if (!selectedVersion || !selectedMeta || selectedMeta.encryptedLocked) {
      return null;
    }
    return computeLineDiff(selectedMeta.text, currentContent);
  }, [selectedVersion, selectedMeta, currentContent]);

  const visibleDiffLines = useMemo(() => {
    if (!activeDiff) return [];
    return changesOnly
      ? collapseEqualContext(activeDiff.lines, 2)
      : activeDiff.lines;
  }, [activeDiff, changesOnly]);

  const handleSaveCheckpoint = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isOfflineNote || savingCheckpoint || !versionable) return;
    setSavingCheckpoint(true);
    try {
      await onFlushBeforeSnapshot?.();
      const label = checkpointLabel.trim() || 'Manual checkpoint';
      const created = await notesApi.createNoteVersion(noteId, label);
      setVersions((prev) => [created, ...prev].slice(0, maxVersions));
      setCheckpointLabel('');
      setSelectedId(created.id);
      setInspectorTab('diff');
      setNowMs(Date.now());

      if (isEncryptedContent(created.content) && sessionPassphrase) {
        try {
          const plain = await decryptLockedNote(
            created.content,
            sessionPassphrase
          );
          setDecryptedMap((prev) => ({
            ...prev,
            [created.id]: { text: plain.content },
          }));
        } catch {
          setDecryptedMap((prev) => ({
            ...prev,
            [created.id]: { text: '', failed: true },
          }));
        }
      }

      toast.success('Checkpoint saved');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to save checkpoint';
      toast.error(msg);
    } finally {
      setSavingCheckpoint(false);
    }
  };

  const handleDeleteVersion = async (versionId: number) => {
    setDeletingId(versionId);
    try {
      await notesApi.deleteNoteVersion(noteId, versionId);
      setVersions((prev) => {
        const next = prev.filter((v) => v.id !== versionId);
        if (selectedId === versionId) {
          setSelectedId(next.length > 0 ? next[0].id : 'current');
        }
        return next;
      });
      toast.success('Snapshot deleted');
    } catch {
      toast.error('Failed to delete snapshot');
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestore = async () => {
    if (!selectedVersion || restoringId !== null) return;
    setRestoringId(selectedVersion.id);
    try {
      const res = await notesApi.restoreNoteVersion(noteId, selectedVersion.id);
      onRestored(res.note);
      toast.success(
        res.safetyVersionId
          ? 'Version restored (previous state saved as "Before restore")'
          : 'Version restored'
      );
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to restore version';
      toast.error(msg);
    } finally {
      setRestoringId(null);
    }
  };

  const handleCopyText = async () => {
    const text =
      selectedId === 'current'
        ? currentContent
        : selectedMeta && !selectedMeta.encryptedLocked
          ? selectedMeta.text
          : '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Could not copy text');
    }
  };

  const getLabelBadge = (label: string | null) => {
    if (!label) {
      return {
        text: 'Auto-save',
        className:
          'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
      };
    }
    if (label === 'Before restore') {
      return {
        text: label,
        className:
          'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300',
      };
    }
    return {
      text: label,
      className:
        'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
    };
  };

  const isIdenticalToCurrent =
    Boolean(selectedVersion) &&
    Boolean(selectedMeta) &&
    !selectedMeta?.encryptedLocked &&
    !selectedMeta?.titleChanged &&
    activeDiff?.addedCount === 0 &&
    activeDiff?.removedCount === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Note Version History"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[85vh] max-h-[760px] flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#11131a] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <HistoryIcon size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  Time Machine
                </h2>
                {!isOfflineNote && (
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
                    {versions.length} / {maxVersions}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {currentTitle || 'Untitled Note'}
                {isEncryptedNote ? ' · AES-256 encrypted' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
            {!isOfflineNote && versionable && (
              <form
                onSubmit={(e) => void handleSaveCheckpoint(e)}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={checkpointLabel}
                  onChange={(e) => setCheckpointLabel(e.target.value)}
                  maxLength={60}
                  placeholder="Checkpoint label (optional)"
                  className="hidden sm:block w-48 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="submit"
                  disabled={savingCheckpoint}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium shrink-0 transition-colors"
                >
                  <PlusIcon size={13} />
                  <span>
                    {savingCheckpoint ? 'Saving...' : 'Save Checkpoint'}
                  </span>
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close version history"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        {isOfflineNote ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 flex items-center justify-center">
              <HistoryIcon size={22} />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Offline note not synced yet
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
              Version History is stored in the cloud and will be available as
              soon as this note syncs online.
            </p>
          </div>
        ) : loading ? (
          <div className="flex-1 flex items-center justify-center text-xs text-zinc-500">
            Loading snapshots...
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            {/* Left Timeline Pane */}
            <aside className="md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-[#0e1016] overflow-y-auto p-3 space-y-2 max-h-56 md:max-h-none">
              {/* Current Live Version */}
              <button
                type="button"
                onClick={() => {
                  setSelectedId('current');
                  if (inspectorTab === 'diff') setInspectorTab('preview');
                }}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  selectedId === 'current'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/35 shadow-xs'
                    : 'border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#141720] hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Current Version
                  </span>
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    Live
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  <span>{formatRelativeTime(currentUpdatedAt, nowMs)}</span>
                  <span>{currentWordCount} words</span>
                </div>
              </button>

              {/* Historical Snapshots */}
              {versions.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-2.5 mt-2">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    No snapshots yet. Daily Notes auto-saves a snapshot every 5
                    minutes of editing or whenever major changes happen.
                  </p>
                  {versionable && (
                    <button
                      type="button"
                      disabled={savingCheckpoint}
                      onClick={() => void handleSaveCheckpoint()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                    >
                      <PlusIcon size={12} />
                      Save First Checkpoint
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 pt-1">
                  {versions.map((v) => {
                    const meta = versionMetaMap.get(v.id);
                    const badge = getLabelBadge(v.label);
                    const isSelected = selectedId === v.id;
                    return (
                      <div
                        key={v.id}
                        className={`group relative rounded-xl border transition-colors ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/35 shadow-xs'
                            : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#141720] hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(v.id);
                            setInspectorTab('diff');
                          }}
                          className="w-full text-left p-3 pr-8"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${badge.className}`}
                            >
                              {badge.text}
                            </span>
                            {meta?.encryptedLocked && (
                              <LockIcon
                                size={11}
                                className="text-amber-500 shrink-0"
                              />
                            )}
                          </div>
                          <div className="mt-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {v.title || 'Untitled Note'}
                          </div>
                          <div className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                            {formatRelativeTime(v.createdAt, nowMs)} ·{' '}
                            {new Date(v.createdAt).toLocaleString()}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] tabular-nums">
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {meta?.encryptedLocked
                                ? 'Encrypted'
                                : `${meta?.wordCount ?? v.wordCount} words`}
                            </span>
                            {meta &&
                              !meta.encryptedLocked &&
                              (meta.addedCount > 0 || meta.removedCount > 0 ? (
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <span className="text-emerald-600 dark:text-emerald-400">
                                    +{meta.addedCount}
                                  </span>
                                  <span className="text-rose-600 dark:text-rose-400">
                                    −{meta.removedCount}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-zinc-400">No diff</span>
                              ))}
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === v.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteVersion(v.id);
                          }}
                          title="Delete snapshot"
                          aria-label="Delete snapshot"
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-2.5 right-2 p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-opacity"
                        >
                          <TrashIcon size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Right Inspector Pane */}
            <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-white dark:bg-[#11131a]">
              {/* Inspector Top Bar */}
              <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {selectedVersion
                      ? selectedVersion.title || 'Untitled Note'
                      : currentTitle || 'Untitled Note'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {selectedVersion ? (
                      <>
                        {new Date(selectedVersion.createdAt).toLocaleString()}
                        {selectedMeta && !selectedMeta.encryptedLocked && (
                          <span>
                            {' · '}
                            {selectedMeta.wordCount} words
                            {(() => {
                              const delta =
                                currentWordCount - selectedMeta.wordCount;
                              if (delta === 0) return ' (same count)';
                              return delta > 0
                                ? ` (+${delta} in current)`
                                : ` (${delta} in current)`;
                            })()}
                          </span>
                        )}
                      </>
                    ) : (
                      `Live working copy · ${currentWordCount} words`
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {selectedVersion &&
                    inspectorTab === 'diff' &&
                    !selectedMeta?.encryptedLocked &&
                    !isIdenticalToCurrent && (
                      <button
                        type="button"
                        onClick={() => setChangesOnly((v) => !v)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          changesOnly
                            ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {changesOnly ? 'Changes only' : 'Full diff'}
                      </button>
                    )}

                  <div className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-[#191d28] border border-zinc-200/70 dark:border-zinc-800">
                    {(selectedVersion
                      ? ([
                          { id: 'diff', label: 'Changes' },
                          { id: 'preview', label: 'Preview' },
                          { id: 'raw', label: 'Raw Text' },
                        ] as const)
                      : ([
                          { id: 'preview', label: 'Preview' },
                          { id: 'raw', label: 'Raw Text' },
                        ] as const)
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setInspectorTab(tab.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          inspectorTab === tab.id
                            ? 'bg-white dark:bg-[#252a3a] text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Inspector Content */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4">
                {selectedVersion && selectedMeta?.encryptedLocked ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
                    <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <LockIcon size={20} />
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Encrypted with a different passphrase
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
                      This snapshot was locked under a previous passphrase, so
                      it cannot be previewed while unlocked with the current
                      one. You can still restore it and unlock it later.
                    </p>
                  </div>
                ) : inspectorTab === 'diff' && selectedVersion && activeDiff ? (
                  <div className="space-y-3">
                    {/* Title Diff Banner */}
                    {selectedMeta?.titleChanged && (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 p-3 text-xs space-y-1">
                        <div className="font-semibold text-amber-800 dark:text-amber-300 text-[11px]">
                          Title changed
                        </div>
                        <div className="font-mono text-[11px] text-rose-700 dark:text-rose-300">
                          − {selectedVersion.title || 'Untitled Note'}
                        </div>
                        <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                          + {currentTitle || 'Untitled Note'}
                        </div>
                      </div>
                    )}

                    {/* Legend */}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-rose-200 dark:bg-rose-900/70" />
                        In this snapshot (−{activeDiff.removedCount})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-200 dark:bg-emerald-900/70" />
                        Added in current (+{activeDiff.addedCount})
                      </span>
                    </div>

                    {isIdenticalToCurrent ? (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 p-6 text-center text-xs text-emerald-800 dark:text-emerald-300">
                        Identical to the current version.
                      </div>
                    ) : (
                      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-x-auto bg-zinc-50/40 dark:bg-[#0c0e14]">
                        <table className="w-full border-collapse font-mono text-[11px] leading-5">
                          <tbody>
                            {visibleDiffLines.map((line, idx) => {
                              if (line.type === 'ellipsis') {
                                return (
                                  <tr
                                    key={`gap-${idx}`}
                                    className="bg-zinc-100/80 dark:bg-zinc-900/70 text-zinc-400"
                                  >
                                    <td
                                      colSpan={4}
                                      className="px-3 py-1 text-center text-[10px] select-none"
                                    >
                                      ⋯ {line.hiddenCount} unchanged{' '}
                                      {line.hiddenCount === 1 ? 'line' : 'lines'}{' '}
                                      hidden ⋯
                                    </td>
                                  </tr>
                                );
                              }

                              const rowBg =
                                line.type === 'added'
                                  ? 'bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100'
                                  : line.type === 'removed'
                                    ? 'bg-rose-50/90 dark:bg-rose-950/35 text-rose-950 dark:text-rose-100'
                                    : 'text-zinc-700 dark:text-zinc-300';
                              const marker =
                                line.type === 'added'
                                  ? '+'
                                  : line.type === 'removed'
                                    ? '−'
                                    : ' ';

                              return (
                                <tr key={idx} className={rowBg}>
                                  <td className="w-9 px-2 py-0.5 text-right select-none text-zinc-400 border-r border-zinc-200/60 dark:border-zinc-800/60 tabular-nums">
                                    {line.oldLine ?? ''}
                                  </td>
                                  <td className="w-9 px-2 py-0.5 text-right select-none text-zinc-400 border-r border-zinc-200/60 dark:border-zinc-800/60 tabular-nums">
                                    {line.newLine ?? ''}
                                  </td>
                                  <td className="w-5 px-1.5 py-0.5 text-center select-none font-bold opacity-80">
                                    {marker}
                                  </td>
                                  <td className="px-2 py-0.5 whitespace-pre-wrap break-words">
                                    {line.text || '\u00A0'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : inspectorTab === 'raw' ? (
                  <pre className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0c0e14] font-mono text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
                    {selectedVersion
                      ? selectedMeta?.text || '(empty note)'
                      : currentContent || '(empty note)'}
                  </pre>
                ) : (
                  <div className="max-w-3xl mx-auto">
                    <MarkdownPreview
                      content={
                        selectedVersion
                          ? (selectedMeta?.text ?? '')
                          : currentContent
                      }
                    />
                  </div>
                )}
              </div>

              {/* Footer Action Bar */}
              {selectedVersion && (
                <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#151822] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Current version is auto-saved as a checkpoint before
                    restoring.
                  </span>
                  <div className="flex items-center gap-2">
                    {selectedMeta && !selectedMeta.encryptedLocked && (
                      <button
                        type="button"
                        onClick={() => void handleCopyText()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                      >
                        {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                        <span>{copied ? 'Copied' : 'Copy Text'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={restoringId !== null}
                      onClick={() => void handleRestore()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                    >
                      <RotateCcwIcon size={13} />
                      <span>
                        {restoringId === selectedVersion.id
                          ? 'Restoring...'
                          : 'Restore This Version'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
