import { useRef, useState } from 'react';
import { useEscape } from '../../hooks/useEscape';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { authApi, downloadRecoveryKeyFile } from '../../api/auth';
import type { Folder, User } from '../../types';
import { formatByteSize } from '../../utils/htmlImport';
import { useUIStore } from '../../store/uiStore';
import GoogleSignInButton from '../ui/GoogleSignInButton';
import ReminderAlertsSwitch from '../ui/ReminderAlertsSwitch';
import { createWorkspaceBackup, describeLeftOut } from '../../utils/workspaceBackup';
import { resumePush } from '../../utils/pushDevice';
import GoogleDriveSyncSection from './GoogleDriveSyncSection';
import {
  importMarkdownFiles,
  parseBackupJson,
  describeRestore,
  restoreWorkspaceBackup,
  type ParsedBackup,
} from '../../utils/workspaceImport';
import { getTodayDateKey } from '../../types/workspace';
import {
  buildIosShortcutUrl,
  buildShareBookmarklet,
} from '../../utils/shareTarget';
import {
  CheckIcon,
  CompassIcon,
  CopyIcon,
  DownloadIcon,
  KeyIcon,
  LogOutIcon,
  PaletteIcon,
  ShareIcon,
  ShieldIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from '../ui/Icons';

interface SettingsModalProps {
  open: boolean;
  user: User;
  folders?: Folder[];
  onClose: () => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
  onWorkspaceImported?: () => Promise<void>;
  onOpenAppearance?: () => void;
  onStartTour?: () => void;
  onOpenShareCapture?: () => void;
}

export default function SettingsModal({
  open,
  user,
  folders = [],
  onClose,
  onLogout,
  onAccountDeleted,
  onWorkspaceImported,
  onOpenAppearance,
  onStartTour,
  onOpenShareCapture,
}: SettingsModalProps) {
  const theme = useUIStore((s) => s.theme);
  // Accounts created with Google have no password to change or confirm with.
  const hasPassword = user.hasPassword !== false;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [exporting, setExporting] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const mdInputRef = useRef<HTMLInputElement | null>(null);
  const [parsedBackup, setParsedBackup] = useState<ParsedBackup | null>(null);
  const [restoreModules, setRestoreModules] = useState(true);
  const [importProgress, setImportProgress] = useState<{
    label: string;
    current: number;
    total: number;
  } | null>(null);
  const [importingMdFolder, setImportingMdFolder] = useState<string>('unfiled');

  const queryClient = useQueryClient();
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [recoveryPw, setRecoveryPw] = useState('');
  const [generatingKey, setGeneratingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const { data: usage } = useQuery({
    queryKey: ['auth', 'usage'],
    queryFn: () => authApi.getUsage(),
    enabled: open,
  });

  const { data: recoveryStatus } = useQuery({
    queryKey: ['auth', 'recovery-key'],
    queryFn: () => authApi.getRecoveryKeyStatus(),
    enabled: open,
  });

  const { data: authConfig } = useQuery({
    queryKey: ['auth', 'config'],
    queryFn: () => authApi.getConfig(),
    enabled: open && !hasPassword,
  });

  useEscape(() => {
    // The recovery key is shown only once, and the rest must finish first.
    const keepOpen =
      revealedKey || importProgress || savingPassword || generatingKey || deleting;
    if (!keepOpen) onClose();
  }, open);

  if (!open) return null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }

    setSavingPassword(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      toast.success('Password updated. Other devices are signed out.');
      void resumePush(user.id); // the new password ended this device's notifications too
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to update password';
      toast.error(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const { blob, leftOut } = await createWorkspaceBackup((label, current, total) =>
        setImportProgress({ label, current, total })
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daily-notes-backup-${getTodayDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Phones can take a while to save a large backup.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (leftOut.length > 0) toast.error(describeLeftOut(leftOut), { duration: 12000 });
      else toast.success(`Backup downloaded (${formatByteSize(blob.size)})`);
    } catch {
      toast.error('Failed to export backup');
    } finally {
      setImportProgress(null);
      setExporting(false);
    }
  };

  const handlePickBackupFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setParsedBackup(parsed);
    } catch (err: unknown) {
      setParsedBackup(null);
      toast.error(err instanceof Error ? err.message : 'Invalid backup file');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!parsedBackup) return;
    setImportProgress({ label: 'Starting restore...', current: 0, total: 1 });
    try {
      const summary = await restoreWorkspaceBackup(
        parsedBackup,
        { restoreModules },
        (label, current, total) => setImportProgress({ label, current, total })
      );
      setParsedBackup(null);
      await queryClient.invalidateQueries({ queryKey: ['auth', 'usage'] });
      if (onWorkspaceImported) await onWorkspaceImported();
      toast.success(
        describeRestore(summary),
        { duration: 8000 }
      );
    } catch {
      toast.error('Backup restore failed');
    } finally {
      setImportProgress(null);
    }
  };

  const handleImportMarkdown = async (fileList: FileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const folderId =
      importingMdFolder === 'unfiled' ? null : Number(importingMdFolder);
    setImportProgress({ label: 'Importing notes...', current: 0, total: files.length });
    try {
      const res = await importMarkdownFiles(
        files,
        Number.isFinite(folderId) ? folderId : null,
        (label, current, total) => setImportProgress({ label, current, total })
      );
      await queryClient.invalidateQueries({ queryKey: ['auth', 'usage'] });
      if (onWorkspaceImported) await onWorkspaceImported();
      toast.success(
        `Imported ${res.importedCount} note${res.importedCount === 1 ? '' : 's'}${res.failedCount > 0 ? ` (${res.failedCount} skipped)` : ''}`
      );
    } catch {
      toast.error('Failed to import Markdown files');
    } finally {
      setImportProgress(null);
      if (mdInputRef.current) mdInputRef.current.value = '';
    }
  };

  const deleteAccount = async (
    confirmation: { password: string } | { googleCredential: string }
  ) => {
    setDeleting(true);
    try {
      await authApi.deleteAccount(confirmation);
      toast.success('Account permanently deleted');
      onAccountDeleted();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to delete account';
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasPassword && deletePassword) await deleteAccount({ password: deletePassword });
  };

  const handleRegenerateRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryPw) return;
    setGeneratingKey(true);
    try {
      const res = await authApi.regenerateRecoveryKey(recoveryPw);
      setRevealedKey(res.recoveryKey);
      setCopiedKey(false);
      setRecoveryPw('');
      await queryClient.invalidateQueries({ queryKey: ['auth', 'recovery-key'] });
      toast.success('New Recovery Key generated — save it safely');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to generate recovery key';
      toast.error(msg);
    } finally {
      setGeneratingKey(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between sticky top-0 bg-white dark:bg-[#161922] z-10">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Account & Workspace Settings
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
            >
              <LogOutIcon size={13} />
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {onOpenAppearance && (
            <section className="p-3.5 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <PaletteIcon size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Theme &amp; Typography Studio
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    Accent color, paper surfaces, font &amp; spacing
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAppearance();
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shrink-0"
              >
                Customize
              </button>
            </section>
          )}
          {onStartTour && (
            <section className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0f1117] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <CompassIcon size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Guided Feature Tour
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    Replay the 10-step walkthrough of every tool
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartTour();
                }}
                className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-[#1a1d27] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-medium shrink-0"
              >
                Start Tour
              </button>
            </section>
          )}
          <section className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0f1117]">
            <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">Reminders</div>
            <ReminderAlertsSwitch userId={user.id} />
          </section>

          {/* Storage & Fair Usage */}
          <section className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0f1117] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                Cloud Storage &amp; Quota
              </span>
              {usage?.unlimited ? (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-zinc-500">
                    {formatByteSize(usage.usedBytes)} used · {usage.noteCount} items
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                    Unlimited
                  </span>
                </div>
              ) : (
                <span className="font-mono text-[11px] text-zinc-500">
                  {usage
                    ? `${formatByteSize(usage.usedBytes)} / ${formatByteSize(
                        usage.maxBytes ?? 15728640
                      )} · ${usage.noteCount}/${usage.maxNotes ?? 2000} items`
                    : 'Loading...'}
                </span>
              )}
            </div>
            {!usage?.unlimited && (
              <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    (usage?.percentUsed ?? 0) > 90
                      ? 'bg-rose-500'
                      : (usage?.percentUsed ?? 0) > 75
                      ? 'bg-amber-500'
                      : 'bg-indigo-600'
                  }`}
                  style={{ width: `${Math.min(100, usage?.percentUsed ?? 0)}%` }}
                />
              </div>
            )}
            <p className="text-[10px] text-zinc-400">
              Images are auto-compressed to WebP · Trash auto-purges after 30 days
            </p>
          </section>

          {/* Bring Your Own Google Drive Sync */}
          <GoogleDriveSyncSection onWorkspaceImported={onWorkspaceImported} />

          {!hasPassword && (
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <KeyIcon size={13} />
                <span>Sign-in</span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                You sign in with Google ({user.email}), so there is no separate password here.
              </p>
            </section>
          )}

          {hasPassword && (
            <>
          {/* Change Password */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <KeyIcon size={13} />
              <span>Security & Password</span>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-2.5">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                placeholder="Current password"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="New password (min 6 chars)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Confirm new password"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium disabled:opacity-50"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </section>

          {/* Personal Recovery Key */}
          <section className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <KeyIcon size={13} />
                <span>Password Recovery Key</span>
              </div>
              <span
                className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                  recoveryStatus?.configured
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                }`}
              >
                {recoveryStatus?.configured
                  ? `Active · ${new Date(recoveryStatus.createdAt!).toLocaleDateString()}`
                  : 'Not Set Yet'}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Reset a forgotten password anytime using your private Recovery Key — zero email limits or lockouts.
            </p>

            {revealedKey && (
              <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2.5">
                <div className="text-center font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400 select-all">
                  {revealedKey}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(revealedKey);
                      setCopiedKey(true);
                      toast.success('Copied Recovery Key');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs font-medium"
                  >
                    {copiedKey ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                    <span>{copiedKey ? 'Copied!' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadRecoveryKeyFile(user.email, revealedKey)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs font-medium"
                  >
                    <DownloadIcon size={12} />
                    <span>Download .txt</span>
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleRegenerateRecoveryKey} className="flex flex-wrap gap-2">
              <input
                type="password"
                value={recoveryPw}
                onChange={(e) => setRecoveryPw(e.target.value)}
                required
                placeholder="Confirm password to generate/rotate key"
                className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={generatingKey}
                className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 disabled:opacity-50"
              >
                {generatingKey
                  ? 'Generating...'
                  : recoveryStatus?.configured
                  ? 'Rotate Key'
                  : 'Generate Key'}
              </button>
            </form>
          </section>
            </>
          )}

          {/* Backup, Restore & Import */}
          <section className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <DownloadIcon size={13} />
              <span>Backup, Restore &amp; Import</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Export your workspace with its uploaded files, merge-restore a previous JSON backup, or bulk-import Markdown (
              <code className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px]">
                .md
              </code>
              ) and{' '}
              <code className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px]">
                .txt
              </code>{' '}
              files.
            </p>

            {importProgress && (
              <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                  <span className="truncate">{importProgress.label}</span>
                  <span className="tabular-nums shrink-0">
                    {importProgress.current}/{importProgress.total}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-indigo-200/70 dark:bg-indigo-900 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all"
                    style={{
                      width: `${importProgress.total > 0 ? Math.min(100, (importProgress.current / importProgress.total) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportAll}
                disabled={exporting || Boolean(importProgress)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 disabled:opacity-50"
              >
                <DownloadIcon size={13} />
                <span>{exporting ? 'Preparing backup...' : 'Download JSON Backup'}</span>
              </button>

              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handlePickBackupFile(file);
                }}
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                disabled={Boolean(importProgress)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 disabled:opacity-50"
              >
                <UploadIcon size={13} className="text-indigo-500" />
                <span>Restore JSON Backup</span>
              </button>
            </div>

            {parsedBackup && (
              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2.5">
                <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Ready to merge-restore backup
                  {parsedBackup.exportedAt
                    ? ` (${new Date(parsedBackup.exportedAt).toLocaleDateString()})`
                    : ''}
                </div>
                <div className="text-[11px] text-zinc-600 dark:text-zinc-300 tabular-nums">
                  Found <strong>{parsedBackup.folders.length}</strong> notebooks,{' '}
                  <strong>{parsedBackup.tags.length}</strong> tags,{' '}
                  <strong>{parsedBackup.notes.length}</strong> notes,{' '}
                  <strong>{parsedBackup.files.length}</strong> uploaded files, and{' '}
                  <strong>{parsedBackup.workspaceModules.length}</strong> workspace modules.
                </div>
                <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                  Only what is missing is added. Anything already in your account stays
                  as it is.
                  {parsedBackup.files.length === 0 &&
                    ' This backup has no uploaded files in it.'}
                </div>
                {parsedBackup.workspaceModules.length > 0 && (
                  <label className="inline-flex items-center gap-2 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={restoreModules}
                      onChange={(e) => setRestoreModules(e.target.checked)}
                      className="rounded border-zinc-300 text-indigo-600"
                    />
                    <span>Also restore workspace tools (Kanban, Habits, Money, Vault)</span>
                  </label>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmRestore()}
                    disabled={Boolean(importProgress)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Start Merge Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setParsedBackup(null)}
                    disabled={Boolean(importProgress)}
                    className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-zinc-200/60 dark:border-zinc-800/60 flex flex-wrap items-center gap-2">
              <select
                value={importingMdFolder}
                onChange={(e) => setImportingMdFolder(e.target.value)}
                className="px-2 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-800 dark:text-zinc-200"
              >
                <option value="unfiled">Target: Unfiled</option>
                {folders.map((f) => (
                  <option key={f.id} value={String(f.id)}>
                    Target: {f.name}
                  </option>
                ))}
              </select>

              <input
                ref={mdInputRef}
                type="file"
                multiple
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleImportMarkdown(e.target.files);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => mdInputRef.current?.click()}
                disabled={Boolean(importProgress)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 disabled:opacity-50"
              >
                <UploadIcon size={13} className="text-indigo-500" />
                <span>Bulk Import .md / .txt</span>
              </button>
            </div>
          </section>

          {/* Mobile Share & Web Clipper */}
          <section className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <ShareIcon size={13} />
              <span>Mobile Share &amp; Web Clipper</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Install Daily Notes as a PWA on Android/Chrome/Edge to share links, text, screenshots, PDFs, or HTML files straight from your phone&apos;s Share sheet. On desktop or iOS, use the bookmarklet or Shortcut URL below.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      buildShareBookmarklet(window.location.origin)
                    );
                    toast.success(
                      'Bookmarklet copied! Create a browser bookmark and paste this as the URL.'
                    );
                  } catch {
                    toast.error('Could not copy bookmarklet');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100"
              >
                <CopyIcon size={12} className="text-indigo-500" />
                <span>Copy Web Clipper Bookmarklet</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      buildIosShortcutUrl(window.location.origin)
                    );
                    toast.success('iOS Shortcut URL copied!');
                  } catch {
                    toast.error('Could not copy URL');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100"
              >
                <CopyIcon size={12} className="text-emerald-500" />
                <span>Copy iOS Shortcut URL</span>
              </button>
              {onOpenShareCapture && (
                <button
                  type="button"
                  onClick={onOpenShareCapture}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/80 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 text-xs font-medium text-indigo-700 dark:text-indigo-300"
                >
                  <ShareIcon size={12} />
                  <span>Test Share Inbox</span>
                </button>
              )}
            </div>
          </section>

          {/* Privacy & Legal */}
          <section className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <ShieldIcon size={13} />
              <span>Privacy & Compliance</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Your notes and account credentials are stored privately with no third-party ad tracking.{' '}
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
              >
                Privacy Policy
              </a>
              {' · '}
              <a
                href="/terms.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
              >
                Terms of Service
              </a>
            </p>
          </section>

          {/* Danger Zone */}
          <section className="pt-5 border-t border-rose-200/80 dark:border-rose-900/50 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <TrashIcon size={13} />
              <span>Danger Zone</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Permanently delete your account and all notes, notebooks, tags, and reminders. This action cannot be undone.
            </p>

            {!confirmDeleteOpen ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium"
              >
                Delete My Account...
              </button>
            ) : (
              <form
                onSubmit={handleDeleteAccount}
                className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20 space-y-2.5"
              >
                {hasPassword ? (
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  required
                  placeholder="Enter your password to confirm deletion"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
                ) : (
                  <>
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      Choosing your Google account below deletes your Daily Notes account right away.
                    </p>
                    <GoogleSignInButton
                      clientId={authConfig?.googleClientId}
                      dark={theme === 'dark'}
                      onCredential={(googleCredential) => {
                        if (!deleting) void deleteAccount({ googleCredential });
                      }}
                    />
                  </>
                )}
                <div className="flex items-center gap-2">
                  {hasPassword && (
                  <button
                    type="submit"
                    disabled={deleting}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium disabled:opacity-50"
                  >
                    {deleting ? 'Deleting...' : 'Permanently Delete Account'}
                  </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteOpen(false);
                      setDeletePassword('');
                    }}
                    className="px-3 py-1.5 text-xs text-zinc-500 hover:text-zinc-700"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
