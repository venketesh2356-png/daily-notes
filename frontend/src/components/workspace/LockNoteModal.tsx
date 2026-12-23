import { useState, type FormEvent } from 'react';
import { useEscape } from '../../hooks/useEscape';
import { LockIcon, ShieldIcon, UnlockIcon, XIcon } from '../ui/Icons';

interface LockNoteModalProps {
  noteTitle: string;
  isCurrentlyEncrypted: boolean;
  currentHint?: string | null;
  onClose: () => void;
  onLock: (passphrase: string, hint: string) => Promise<void>;
  onRelockNow: () => Promise<void>;
  onChangePassphrase: (passphrase: string, hint: string) => Promise<void>;
  onRemoveEncryption: () => Promise<void>;
}

export default function LockNoteModal({
  noteTitle,
  isCurrentlyEncrypted,
  currentHint,
  onClose,
  onLock,
  onRelockNow,
  onChangePassphrase,
  onRemoveEncryption,
}: LockNoteModalProps) {
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hint, setHint] = useState(currentHint ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEscape(() => {
    if (!busy) onClose();
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (passphrase.length < 4) {
      setError('Passphrase or PIN must be at least 4 characters');
      return;
    }
    if (passphrase !== confirm) {
      setError('Passphrases do not match');
      return;
    }
    setBusy(true);
    try {
      if (isCurrentlyEncrypted) {
        await onChangePassphrase(passphrase, hint);
      } else {
        await onLock(passphrase, hint);
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Encryption failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRelock = async () => {
    setBusy(true);
    try {
      await onRelockNow();
      onClose();
    } catch {
      setError('Could not lock the note. Nothing was lost; please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    const ok = window.confirm(
      'Permanently remove AES-256 encryption from this note? Its contents will be stored as readable text.'
    );
    if (!ok) return;
    setBusy(true);
    try {
      await onRemoveEncryption();
      onClose();
    } catch {
      setError('Could not remove the lock. Nothing was lost; please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
                <LockIcon size={14} />
              </span>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {isCurrentlyEncrypted
                  ? 'Manage AES-256 Lock'
                  : 'Lock Note with AES-256'}
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 truncate">
              {noteTitle || 'Untitled Note'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <XIcon size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
            <ShieldIcon size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Zero-knowledge encryption:</strong> This note is encrypted
              inside your browser using AES-256-GCM. Your passphrase is never
              sent to our servers and <strong>cannot be recovered</strong> if
              forgotten.
              {!isCurrentlyEncrypted &&
                ' Locking also deletes the readable versions in this note’s history.'}
            </span>
          </div>

          {isCurrentlyEncrypted && (
            <button
              type="button"
              onClick={() => void handleRelock()}
              disabled={busy}
              className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <LockIcon size={13} />
              <span>Lock Note Now</span>
            </button>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {isCurrentlyEncrypted ? 'Change Passphrase / Hint' : 'Set Passphrase or PIN'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Min 4 characters"
                required
                className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm passphrase"
                required
                className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <input
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="Optional memory hint (stored unencrypted)"
              maxLength={120}
              className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {busy
                ? 'Encrypting...'
                : isCurrentlyEncrypted
                  ? 'Update Passphrase'
                  : 'Encrypt & Lock Note'}
            </button>
          </form>

          {isCurrentlyEncrypted && (
            <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => void handleRemove()}
                disabled={busy}
                className="w-full py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-rose-100 dark:hover:bg-rose-950/60 disabled:opacity-50"
              >
                <UnlockIcon size={13} />
                <span>Remove Encryption Permanently</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
