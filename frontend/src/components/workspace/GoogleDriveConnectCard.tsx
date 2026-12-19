import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { authApi } from '../../api/auth';
import {
  connectGoogleDrive,
  getSavedGoogleClientId,
  resolveGoogleClientId,
  saveGoogleClientId,
  type GoogleDriveMeta,
} from '../../utils/googleDrive';
import {
  CheckIcon,
  ChevronDownIcon,
  CloudIcon,
  CopyIcon,
  ShieldIcon,
} from '../ui/Icons';

interface GoogleDriveConnectCardProps {
  onConnected: (meta: GoogleDriveMeta) => void;
  existingMeta?: GoogleDriveMeta | null;
  compact?: boolean;
}

export default function GoogleDriveConnectCard({
  onConnected,
  existingMeta = null,
  compact = false,
}: GoogleDriveConnectCardProps) {
  const { data: config } = useQuery({
    queryKey: ['auth', 'config'],
    queryFn: () => authApi.getConfig(),
    staleTime: 5 * 60_000,
  });

  const serverClientId = config?.googleClientId?.trim() || '';
  const [localClientId, setLocalClientId] = useState<string>(() =>
    getSavedGoogleClientId()
  );
  const [draftClientId, setDraftClientId] = useState<string>(() =>
    getSavedGoogleClientId()
  );
  const [showSetup, setShowSetup] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  const resolvedClientId = serverClientId || resolveGoogleClientId(null) || localClientId;
  const setupVisible = showSetup || !resolvedClientId;
  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://daily-notes-os.pages.dev';

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftClientId.trim();
    saveGoogleClientId(cleaned);
    setLocalClientId(cleaned);
    if (cleaned) {
      toast.success('Google OAuth Client ID saved locally');
      setShowSetup(false);
    } else {
      toast.success('Cleared saved Client ID');
    }
  };

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(currentOrigin);
      setCopiedOrigin(true);
      toast.success('Origin URL copied');
      window.setTimeout(() => setCopiedOrigin(false), 1800);
    } catch {
      toast.error('Failed to copy origin');
    }
  };

  const handleConnect = async () => {
    if (!resolvedClientId) {
      setShowSetup(true);
      toast.error('Add a Google OAuth Client ID first');
      return;
    }
    setConnecting(true);
    try {
      const { meta } = await connectGoogleDrive(
        resolvedClientId,
        existingMeta ? '' : 'select_account'
      );
      toast.success(`Connected to ${meta.email}`);
      onConnected(meta);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to connect Google Drive';
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] ${
        compact ? 'p-4 space-y-3' : 'p-6 max-w-2xl mx-auto space-y-5'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`${
            compact ? 'w-9 h-9' : 'w-11 h-11'
          } rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0`}
        >
          <CloudIcon size={compact ? 18 : 22} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`${
                compact ? 'text-xs' : 'text-base'
              } font-semibold text-zinc-900 dark:text-zinc-50`}
            >
              {existingMeta
                ? `Reconnect Google Drive (${existingMeta.email})`
                : 'Bring Your Own Google Drive'}
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
              15 GB Free
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
            {existingMeta
              ? 'Your temporary Google session expired. Reconnect in one click to access your files and backups.'
              : 'Store files up to 50 MB and workspace backups directly inside your own Google Drive — using 0 MB of Cloudflare R2 storage.'}
          </p>
        </div>
      </div>

      {!compact && (
        <div className="grid sm:grid-cols-2 gap-2.5 text-[11px]">
          <div className="rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0f1117] px-3 py-2.5">
            <div className="font-semibold text-zinc-800 dark:text-zinc-100">
              0 MB Server Quota Used
            </div>
            <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
              Files upload directly from your browser to Google Drive.
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0f1117] px-3 py-2.5">
            <div className="font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-1">
              <ShieldIcon size={11} className="text-emerald-500" />
              <span>Private `drive.file` Scope</span>
            </div>
            <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
              App only accesses its own &ldquo;Daily Notes OS&rdquo; folder.
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleConnect()}
          disabled={connecting || !resolvedClientId}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
        >
          <CloudIcon size={14} />
          <span>
            {connecting
              ? 'Connecting...'
              : existingMeta
              ? 'Reconnect Google Drive'
              : 'Connect Google Drive'}
          </span>
        </button>

        {resolvedClientId && !serverClientId && (
          <button
            type="button"
            onClick={() => setShowSetup((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium transition-colors"
          >
            <span>Change Client ID</span>
            <ChevronDownIcon
              size={12}
              className={`transition-transform ${setupVisible ? 'rotate-180' : ''}`}
            />
          </button>
        )}

        {serverClientId && (
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
            Site-wide OAuth ready
          </span>
        )}
      </div>

      {setupVisible && !serverClientId && (
        <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 p-3.5 space-y-3">
          <div className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
            One-Time Setup: Add a Free Google OAuth Client ID
          </div>
          <ol className="text-[11px] text-amber-900/85 dark:text-amber-200/85 space-y-1.5 list-decimal pl-4 leading-relaxed">
            <li>
              Open{' '}
              <a
                href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-medium"
              >
                Google Cloud Console
              </a>{' '}
              and enable <strong>Google Drive API</strong>.
            </li>
            <li>
              Go to <strong>Credentials → Create Credentials → OAuth Client ID → Web application</strong>.
            </li>
            <li>
              Under <strong>Authorized JavaScript origins</strong>, paste:{' '}
              <span className="inline-flex items-center gap-1 align-middle">
                <code className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/30 font-mono text-[10px] border border-amber-300/60 dark:border-amber-800/60">
                  {currentOrigin}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyOrigin()}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-200/70 dark:bg-amber-800/50 hover:bg-amber-300/70 text-[10px] font-medium"
                >
                  {copiedOrigin ? <CheckIcon size={10} /> : <CopyIcon size={10} />}
                  <span>{copiedOrigin ? 'Copied' : 'Copy'}</span>
                </button>
              </span>
            </li>
            <li>Copy the generated Client ID (ends with <code className="font-mono text-[10px]">.apps.googleusercontent.com</code>) below.</li>
          </ol>

          <form onSubmit={handleSaveClientId} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={draftClientId}
              onChange={(e) => setDraftClientId(e.target.value)}
              placeholder="1234567890-abcdef.apps.googleusercontent.com"
              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-mono rounded-lg border border-amber-300/80 dark:border-amber-800 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90"
            >
              Save ID
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
