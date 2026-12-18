import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { authApi, downloadRecoveryKeyFile } from '../../api/auth';
import type { User } from '../../types';
import { formatByteSize } from '../../utils/htmlImport';
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  KeyIcon,
  LogOutIcon,
  ShieldIcon,
  TrashIcon,
  XIcon,
} from '../ui/Icons';

interface SettingsModalProps {
  open: boolean;
  user: User;
  onClose: () => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
}

export default function SettingsModal({
  open,
  user,
  onClose,
  onLogout,
  onAccountDeleted,
}: SettingsModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [exporting, setExporting] = useState(false);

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
      toast.success('Password updated');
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
      const data = await authApi.exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daily-notes-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Workspace backup downloaded');
    } catch {
      toast.error('Failed to export backup');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletePassword) return;
    setDeleting(true);
    try {
      await authApi.deleteAccount(deletePassword);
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
                        usage.maxBytes ?? 52428800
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
          </section>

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

          {/* Backup & Export */}
          <section className="pt-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <DownloadIcon size={13} />
              <span>Data Portability</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Download a full JSON archive of your notebooks, tags, notes, checklists, and reminders.
            </p>
            <button
              type="button"
              onClick={handleExportAll}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 disabled:opacity-50"
            >
              <DownloadIcon size={13} />
              <span>{exporting ? 'Preparing backup...' : 'Download JSON Backup'}</span>
            </button>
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
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  required
                  placeholder="Enter your password to confirm deletion"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={deleting}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium disabled:opacity-50"
                  >
                    {deleting ? 'Deleting...' : 'Permanently Delete Account'}
                  </button>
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
