import { useEffect, useState } from 'react';
import { useEscape } from '../../hooks/useEscape';
import toast from 'react-hot-toast';
import { sharesApi, type NoteShareStatus } from '../../api/shares';
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  GlobeIcon,
  LockIcon,
  RotateCcwIcon,
  TrashIcon,
  XIcon,
} from '../ui/Icons';

interface ShareNoteModalProps {
  noteId: number;
  noteTitle: string;
  isHtml: boolean;
  onClose: () => void;
}

type ExpiryChoice = 'keep' | 'never' | '1' | '7' | '30';

export default function ShareNoteModal({
  noteId,
  noteTitle,
  isHtml,
  onClose,
}: ShareNoteModalProps) {
  const [status, setStatus] = useState<NoteShareStatus>({ shared: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expiryChoice, setExpiryChoice] = useState<ExpiryChoice>('never');
  const [passwordInput, setPasswordInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEscape(onClose);

  useEffect(() => {
    let cancelled = false;
    sharesApi
      .getShareStatus(noteId)
      .then((res) => {
        if (!cancelled) {
          setStatus(res);
          setExpiryChoice(res.shared && res.expiresAt ? 'keep' : 'never');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to load share settings. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [noteId]);

  const shareUrl =
    status.shared && status.token
      ? `${window.location.origin}/s/${status.token}`
      : '';

  const buildExpiresInDays = (): number | null | undefined => {
    if (expiryChoice === 'keep') return undefined;
    if (expiryChoice === 'never') return null;
    return Number(expiryChoice);
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Public link copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Copy failed — please select and copy the URL');
    }
  };

  const handleCreateOrSave = async (opts?: {
    regenerate?: boolean;
    clearPassword?: boolean;
  }) => {
    setError(null);
    const trimmedPassword = passwordInput.trim();
    if (!opts?.clearPassword && trimmedPassword && trimmedPassword.length < 4) {
      setError('Password must be at least 4 characters');
      return;
    }

    setSaving(true);
    try {
      const expiresInDays = buildExpiresInDays();
      const payload: {
        password?: string | null;
        expiresInDays?: number | null;
        regenerate?: boolean;
      } = {};
      if (expiresInDays !== undefined) {
        payload.expiresInDays = expiresInDays;
      }
      if (opts?.clearPassword) {
        payload.password = null;
      } else if (trimmedPassword) {
        payload.password = trimmedPassword;
      }
      if (opts?.regenerate) {
        payload.regenerate = true;
      }

      const next = await sharesApi.saveShare(noteId, payload);
      setStatus(next);
      setPasswordInput('');
      setExpiryChoice(next.expiresAt ? 'keep' : 'never');

      if (opts?.regenerate) {
        toast.success('New share link generated (old link disabled)');
      } else if (opts?.clearPassword) {
        toast.success('Password lock removed');
      } else if (!status.shared) {
        toast.success('Public link created');
      } else {
        toast.success('Share settings saved');
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Could not update share settings';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    setError(null);
    setSaving(true);
    try {
      await sharesApi.revokeShare(noteId);
      setStatus({ shared: false });
      setPasswordInput('');
      setExpiryChoice('never');
      toast.success('Public link revoked');
    } catch {
      setError('Failed to revoke share link');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Share {isHtml ? 'HTML Report' : 'Note'}
              </h2>
              {status.shared ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60">
                  <GlobeIcon size={10} />
                  Public Link Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                  <LockIcon size={10} />
                  Private
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {noteTitle || 'Untitled Note'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Close share dialog"
          >
            <XIcon size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-xs text-zinc-400">
              Loading share settings...
            </div>
          ) : !status.shared ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                Create a read-only public link to share this{' '}
                {isHtml ? 'saved HTML document' : 'note'} with anyone. You can add
                an optional password, set an expiration date, or revoke access
                anytime.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Link Expiry
                  </label>
                  <select
                    value={expiryChoice}
                    onChange={(e) => setExpiryChoice(e.target.value as ExpiryChoice)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="never">Never expires</option>
                    <option value="1">1 day</option>
                    <option value="7">7 days</option>
                    <option value="30">30 days</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Password (Optional)
                  </label>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Min 4 characters"
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCreateOrSave()}
                disabled={saving}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {saving ? 'Creating link...' : 'Create Public Link'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Public URL bar */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Shareable URL
                  </label>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-400 tabular-nums">
                    <span>{status.viewCount ?? 0} views</span>
                    {status.expiresAt && (
                      <span>
                        · Expires{' '}
                        {new Date(status.expiresAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-800 dark:text-zinc-200 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shrink-0"
                  >
                    {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open public link in new tab"
                    className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                  >
                    <ExternalLinkIcon size={14} />
                  </a>
                </div>
              </div>

              {/* Security & Expiry settings */}
              <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Expiration
                  </label>
                  <select
                    value={expiryChoice}
                    onChange={(e) => setExpiryChoice(e.target.value as ExpiryChoice)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                  >
                    {status.expiresAt && (
                      <option value="keep">
                        Keep current (
                        {new Date(status.expiresAt).toLocaleDateString()})
                      </option>
                    )}
                    <option value="never">Never expires</option>
                    <option value="1">Reset to 1 day from now</option>
                    <option value="7">Reset to 7 days from now</option>
                    <option value="30">Reset to 30 days from now</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      {status.hasPassword
                        ? 'Password Protected (enter new to change)'
                        : 'Add Password Protection (Optional)'}
                    </label>
                    {status.hasPassword && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleCreateOrSave({ clearPassword: true })
                        }
                        disabled={saving}
                        className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50"
                      >
                        Remove Password
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={
                      status.hasPassword
                        ? 'Leave blank to keep current password'
                        : 'Min 4 characters'
                    }
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => void handleCreateOrSave()}
                  disabled={saving}
                  className="w-full py-2 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>

              {/* Danger / rotation controls */}
              <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleCreateOrSave({ regenerate: true })}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                >
                  <RotateCcwIcon size={12} />
                  <span>Regenerate Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRevoke()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 disabled:opacity-50"
                >
                  <TrashIcon size={12} />
                  <span>Revoke Link</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
