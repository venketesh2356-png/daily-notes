import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { formatByteSize } from '../../utils/htmlImport';
import {
  deleteDriveFile,
  disconnectGoogleDrive,
  downloadDriveFileText,
  DriveAuthError,
  getValidDriveToken,
  listDriveFiles,
  loadDriveMeta,
  syncWorkspaceToGoogleDrive,
  type GoogleDriveFile,
  type GoogleDriveMeta,
} from '../../utils/googleDrive';
import {
  parseBackupJson,
  describeRestore,
  restoreWorkspaceBackup,
} from '../../utils/workspaceImport';
import { describeLeftOut } from '../../utils/workspaceBackup';
import { ToolGuideButton } from '../ui/ToolGuide';
import GoogleDriveConnectCard from './GoogleDriveConnectCard';
import {
  CloudIcon,
  DownloadIcon,
  LogOutIcon,
  RotateCcwIcon,
  TrashIcon,
  UploadIcon,
} from '../ui/Icons';

interface GoogleDriveSyncSectionProps {
  onWorkspaceImported?: () => Promise<void>;
}

export default function GoogleDriveSyncSection({
  onWorkspaceImported,
}: GoogleDriveSyncSectionProps) {
  const queryClient = useQueryClient();
  const [meta, setMeta] = useState<GoogleDriveMeta | null>(() => loadDriveMeta());
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getValidDriveToken()));
  const [backups, setBackups] = useState<GoogleDriveFile[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{
    label: string;
    current: number;
    total: number;
  } | null>(null);

  const isConnected = hasToken && Boolean(meta);

  const handleAuthLost = () => {
    setHasToken(false);
  };

  const loadBackups = async () => {
    if (!getValidDriveToken()) {
      handleAuthLost();
      return;
    }
    setLoadingBackups(true);
    try {
      const list = await listDriveFiles('backups');
      setBackups(list);
      setMeta(loadDriveMeta());
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) {
        handleAuthLost();
      }
    } finally {
      setLoadingBackups(false);
    }
  };

  useEffect(() => {
    if (!isConnected) return;
    let cancelled = false;
    listDriveFiles('backups')
      .then((list) => {
        if (cancelled) return;
        setBackups(list);
        setMeta(loadDriveMeta());
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof DriveAuthError) {
          setHasToken(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isConnected]);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await syncWorkspaceToGoogleDrive(true, (label, current, total) =>
        setRestoreProgress({ label, current, total })
      );
      setMeta(loadDriveMeta());
      await loadBackups();
      if (res.leftOut.length > 0) toast.error(describeLeftOut(res.leftOut), { duration: 12000 });
      else
        toast.success(
          `Synced workspace to Google Drive (${formatByteSize(res.sizeBytes)})`
        );
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) handleAuthLost();
      toast.error(
        err instanceof Error ? err.message : 'Google Drive sync failed'
      );
    } finally {
      setRestoreProgress(null);
      setSyncing(false);
    }
  };

  const handleRestoreBackup = async (file: GoogleDriveFile) => {
    if (
      !window.confirm(
        `Merge-restore "${file.name}" from your Google Drive into this workspace? Only missing notes are added. Notes already here stay as they are.`
      )
    ) {
      return;
    }
    setRestoreProgress({ label: 'Downloading backup from Drive...', current: 0, total: 1 });
    try {
      const jsonText = await downloadDriveFileText(file.id);
      const parsed = parseBackupJson(jsonText);
      const summary = await restoreWorkspaceBackup(
        parsed,
        { restoreModules: true },
        (label, current, total) => setRestoreProgress({ label, current, total })
      );
      await queryClient.invalidateQueries({ queryKey: ['auth', 'usage'] });
      if (onWorkspaceImported) await onWorkspaceImported();
      toast.success(
        describeRestore(summary),
        { duration: 8000 }
      );
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) handleAuthLost();
      toast.error(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setRestoreProgress(null);
    }
  };

  const handleDeleteBackup = async (file: GoogleDriveFile) => {
    if (!window.confirm(`Delete backup "${file.name}" from Google Drive?`)) return;
    try {
      await deleteDriveFile(file.id);
      setBackups((prev) => prev.filter((b) => b.id !== file.id));
      toast.success('Backup removed from Google Drive');
    } catch (err: unknown) {
      if (err instanceof DriveAuthError) handleAuthLost();
      toast.error(err instanceof Error ? err.message : 'Failed to delete backup');
    }
  };

  const handleDisconnect = () => {
    disconnectGoogleDrive();
    setMeta(null);
    setHasToken(false);
    setBackups([]);
    toast.success('Google Drive disconnected');
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <CloudIcon size={13} />
          <span>My Google Drive (15 GB Free)</span>
        </div>
        <ToolGuideButton guideId="google-drive" />
      </div>

      {!isConnected ? (
        <GoogleDriveConnectCard
          compact
          existingMeta={meta}
          onConnected={(connectedMeta) => {
            setMeta(connectedMeta);
            setHasToken(true);
          }}
        />
      ) : (
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="truncate">{meta?.email}</span>
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                {meta?.quotaLimit
                  ? `${formatByteSize(meta.quotaUsed)} / ${formatByteSize(meta.quotaLimit)} Drive used`
                  : 'Connected'}
                {meta?.lastSyncedAt
                  ? ` · Synced ${new Date(meta.lastSyncedAt).toLocaleString('en-GB')}`
                  : ' · Not synced yet'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-rose-600"
            >
              <LogOutIcon size={11} />
              <span>Disconnect</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              disabled={syncing || Boolean(restoreProgress)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              <UploadIcon size={12} />
              <span>{syncing ? 'Syncing...' : 'Sync Workspace to Drive'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadBackups()}
              disabled={loadingBackups}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              <RotateCcwIcon size={12} className={loadingBackups ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>

          {restoreProgress && (
            <div className="p-2.5 rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-white dark:bg-[#0f1117] space-y-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                <span className="truncate">{restoreProgress.label}</span>
                <span className="tabular-nums">
                  {restoreProgress.current}/{restoreProgress.total}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-indigo-100 dark:bg-indigo-950 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all"
                  style={{
                    width: `${
                      restoreProgress.total > 0
                        ? Math.min(100, (restoreProgress.current / restoreProgress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {backups.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-emerald-200/70 dark:border-emerald-900/50">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Saved Snapshots ({backups.length})
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {backups.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        {b.name}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {formatByteSize(b.size)}
                        {b.modifiedTime
                          ? ` · ${new Date(b.modifiedTime).toLocaleDateString('en-GB')}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRestoreBackup(b)}
                        disabled={Boolean(restoreProgress)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-[10px] font-semibold"
                      >
                        <DownloadIcon size={10} />
                        <span>Restore</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBackup(b)}
                        title="Delete snapshot"
                        className="p-1 rounded text-zinc-400 hover:text-rose-600"
                      >
                        <TrashIcon size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
