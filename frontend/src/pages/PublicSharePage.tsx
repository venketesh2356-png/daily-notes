import { useEffect, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import {
  PublicShareError,
  sharesApi,
  type PublicSharedNote,
} from '../api/shares';
import { withPicturesInside } from '../hooks/useFileLinks';
import MarkdownPreview from '../components/editor/MarkdownPreview';
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  GlobeIcon,
  LockIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
} from '../components/ui/Icons';
import {
  downloadHtmlDocument,
  extractRawHtml,
  formatByteSize,
  isHtmlDocument,
  openHtmlInNewTab,
} from '../utils/htmlImport';

interface PublicSharePageProps {
  token: string;
}

const COVER_CLASSES: Record<string, string> = {
  indigo:
    'bg-gradient-to-r from-indigo-500/85 via-violet-500/80 to-purple-500/85',
  emerald:
    'bg-gradient-to-r from-emerald-500/85 via-teal-500/80 to-cyan-500/85',
  amber: 'bg-gradient-to-r from-amber-500/85 via-orange-500/80 to-rose-500/85',
  slate: 'bg-gradient-to-r from-slate-600/85 via-zinc-600/80 to-stone-600/85',
};

function downloadMarkdown(title: string, content: string): void {
  const safeName =
    (title || 'note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'note';
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PublicSharePage({ token }: PublicSharePageProps) {
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    status: number;
    message: string;
  } | null>(null);
  const [lockedMeta, setLockedMeta] = useState<{
    title: string;
    icon: string | null;
    expiresAt: string | null;
  } | null>(null);
  const [note, setNote] = useState<PublicSharedNote | null>(null);
  const [shareMeta, setShareMeta] = useState<{
    expiresAt: string | null;
    viewCount: number;
    createdAt: string;
  } | null>(null);

  const [password, setPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('daily-notes-theme', next ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    let cancelled = false;
    sharesApi
      .getPublicShare(token)
      .then((res) => {
        if (cancelled) return;
        if (res.requiresPassword) {
          setLockedMeta({
            title: res.title,
            icon: res.icon,
            expiresAt: res.expiresAt,
          });
        } else {
          setNote(res.note);
          setShareMeta(res.share);
          document.title = `${res.note.title || 'Shared Note'} — Daily Notes OS`;
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof PublicShareError) {
          setErrorState({ status: err.status, message: err.message });
        } else {
          setErrorState({
            status: 500,
            message: 'Unable to load this shared page right now.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const res = await sharesApi.unlockPublicShare(token, password);
      if (!res.requiresPassword) {
        setLockedMeta(null);
        setNote(res.note);
        setShareMeta(res.share);
        document.title = `${res.note.title || 'Shared Note'} — Daily Notes OS`;
      }
    } catch (err: unknown) {
      if (err instanceof PublicShareError) {
        if (err.status === 404 || err.status === 410) {
          setLockedMeta(null);
          setErrorState({ status: err.status, message: err.message });
        } else {
          setUnlockError(err.message);
        }
      } else {
        setUnlockError('Could not unlock this link. Please try again.');
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!note) return;
    try {
      await navigator.clipboard.writeText(note.content);
      setCopied(true);
      toast.success('Markdown copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Failed to copy');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#0f1117] text-zinc-500 dark:text-zinc-400 text-sm">
        Loading shared page...
      </div>
    );
  }

  if (errorState) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 dark:bg-[#0f1117] px-4 text-center">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] p-8 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 flex items-center justify-center mx-auto">
            <GlobeIcon size={22} />
          </div>
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {errorState.status === 410
              ? 'This Link Has Expired'
              : 'Shared Page Not Found'}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {errorState.message}
          </p>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            <SparklesIcon size={13} />
            <span>Open Daily Notes OS</span>
          </a>
        </div>
      </div>
    );
  }

  if (lockedMeta) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 dark:bg-[#0f1117] px-4">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] p-7 shadow-lg space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
              <LockIcon size={22} />
            </div>
            <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {lockedMeta.icon ? `${lockedMeta.icon} ` : ''}
              {lockedMeta.title || 'Protected Share'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Enter the password to view this shared page.
            </p>
          </div>

          {unlockError && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
              {unlockError}
            </div>
          )}

          <form onSubmit={handleUnlock} className="space-y-3">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoFocus
              required
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={unlocking}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {unlocking ? 'Unlocking...' : 'Unlock Page'}
            </button>
          </form>

          <div className="text-center pt-1">
            <a
              href="/"
              className="text-[11px] text-zinc-400 hover:text-indigo-500 transition-colors"
            >
              Powered by Daily Notes OS
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!note) return null;

  // Shared Saved HTML Document (full viewport sandboxed viewer)
  if (isHtmlDocument(note.content)) {
    const rawHtml = extractRawHtml(note.content);
    const byteSize = new Blob([rawHtml]).size;

    return (
      <div className="h-screen flex flex-col bg-white dark:bg-[#0f1117]">
        <header className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60 text-[11px] font-medium shrink-0">
              <GlobeIcon size={12} />
              <span>Shared HTML</span>
            </span>
            <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {note.icon ? `${note.icon} ` : ''}
              {note.title || 'HTML Report'}
            </h1>
            <span className="text-[11px] text-zinc-400 tabular-nums shrink-0 hidden sm:inline">
              {formatByteSize(byteSize)}
            </span>
            {shareMeta && (
              <span className="text-[11px] text-zinc-400 tabular-nums shrink-0 hidden md:inline">
                · {shareMeta.viewCount} views
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openHtmlInNewTab(rawHtml)}
              title="Open HTML in new tab"
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ExternalLinkIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                void withPicturesInside(rawHtml).then((html) =>
                  downloadHtmlDocument(note.title, html)
                )
              }
              title="Download .html file"
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <DownloadIcon size={14} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle theme"
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {isDark ? <SunIcon size={14} /> : <MoonIcon size={14} />}
            </button>
            <a
              href="/"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold shrink-0"
            >
              <SparklesIcon size={12} />
              <span className="hidden sm:inline">Daily Notes OS</span>
            </a>
          </div>
        </header>

        <iframe
          srcDoc={rawHtml}
          sandbox="allow-scripts allow-downloads allow-popups"
          title={note.title || 'Shared HTML Document'}
          className="flex-1 w-full border-0 bg-white"
        />
      </div>
    );
  }

  // Shared Markdown / Visual Note
  const coverClass = note.coverColor ? COVER_CLASSES[note.coverColor] : null;

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100">
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800 bg-white/85 dark:bg-[#13151d]/85 backdrop-blur-md flex items-center justify-between gap-2">
        <a
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
        >
          <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
            <SparklesIcon size={13} />
          </span>
          <span>Daily Notes OS</span>
        </a>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy MD'}</span>
          </button>
          <button
            type="button"
            onClick={() => downloadMarkdown(note.title, note.content)}
            title="Download Markdown (.md)"
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <DownloadIcon size={14} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title="Toggle theme"
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {isDark ? <SunIcon size={14} /> : <MoonIcon size={14} />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <article className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-xs overflow-hidden">
          {coverClass && <div className={`h-32 sm:h-40 w-full ${coverClass}`} />}

          <div className="p-6 sm:p-10 space-y-6">
            <header className="space-y-3 border-b border-zinc-200/70 dark:border-zinc-800 pb-5">
              {note.icon && <div className="text-4xl">{note.icon}</div>}
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                {note.title || 'Untitled Note'}
              </h1>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  Updated {new Date(note.updatedAt).toLocaleDateString()}
                </span>
                {shareMeta && <span>· {shareMeta.viewCount} views</span>}
                {shareMeta?.expiresAt && (
                  <span>
                    · Expires{' '}
                    {new Date(shareMeta.expiresAt).toLocaleDateString()}
                  </span>
                )}
              </div>

              {note.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {note.tags.map((tag) => (
                    <span
                      key={tag.name}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border"
                      style={{
                        borderColor: `${tag.color}40`,
                        backgroundColor: `${tag.color}15`,
                        color: tag.color,
                      }}
                    >
                      #{tag.name}
                    </span>
                  ))}
                </div>
              )}
            </header>

            <div className="text-[15px] leading-relaxed">
              <MarkdownPreview content={note.content} />
            </div>

            {note.checklistItems.length > 0 && (
              <section className="pt-5 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Checklist
                </h2>
                <ul className="space-y-1.5">
                  {note.checklistItems.map((item, idx) => (
                    <li
                      key={`${item.text}-${idx}`}
                      className="flex items-start gap-2.5 text-sm"
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          item.completed
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-zinc-300 dark:border-zinc-600'
                        }`}
                      >
                        {item.completed && <CheckIcon size={10} />}
                      </span>
                      <span
                        className={
                          item.completed
                            ? 'line-through text-zinc-400'
                            : 'text-zinc-800 dark:text-zinc-200'
                        }
                      >
                        {item.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </article>
      </main>

      <footer className="py-6 text-center text-xs text-zinc-400">
        Shared privately with{' '}
        <a
          href="/"
          className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          Daily Notes OS
        </a>{' '}
        — All-in-one notes, HTML reports & productivity workspace.
      </footer>
    </div>
  );
}
