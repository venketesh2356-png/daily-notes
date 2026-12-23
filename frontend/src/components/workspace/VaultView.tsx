import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import { useCloudModule } from '../../hooks/useCloudModule';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_EXPENSES,
  DEFAULT_SNIPPETS,
  getTodayDateKey,
  type BookmarkItem,
  type ExpenseEntry,
  type ExpenseTrackerState,
  type SnippetItem,
} from '../../types/workspace';
import {
  BookmarkIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  GraduationCapIcon,
  PanelLeftIcon,
  PlusIcon,
  SaveIcon,
  TrashIcon,
  WalletIcon,
} from '../ui/Icons';

interface VaultViewProps {
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
}

const BOOKMARK_CATS = ['Work', 'Learning', 'Tools', 'Reading', 'Design', 'Finance'];
const EXPENSE_CATS = ['Food', 'Travel', 'Software', 'Bills', 'Shopping', 'Other'];

function extractVars(text: string): string[] {
  const matches = text.match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(2, -2))));
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function VaultView({ onSaveToNote }: VaultViewProps) {
  const { sidebarCollapsed, toggleSidebar, setMobileSidebarOpen, setView } =
    useUIStore();
  const [subTab, setSubTab] = useState<'bookmarks' | 'snippets' | 'expenses'>(
    'bookmarks'
  );

  // Bookmarks
  const { data: bookmarks, setData: setBookmarks, syncing: syncingBookmarks } =
    useCloudModule<BookmarkItem[]>('bookmarks', DEFAULT_BOOKMARKS);
  const [bmTitle, setBmTitle] = useState('');
  const [bmUrl, setBmUrl] = useState('');
  const [bmCategory, setBmCategory] = useState('Work');
  const [bmNotes, setBmNotes] = useState('');
  const [bmSearch, setBmSearch] = useState('');
  const [bmCatFilter, setBmCatFilter] = useState('All');

  // Snippets & Prompts
  const { data: snippets, setData: setSnippets, syncing: syncingSnippets } =
    useCloudModule<SnippetItem[]>('snippets', DEFAULT_SNIPPETS);
  const [snipTitle, setSnipTitle] = useState('');
  const [snipKind, setSnipKind] = useState<SnippetItem['kind']>('Prompt');
  const [snipBody, setSnipBody] = useState('');
  const [varValues, setVarValues] = useState<Record<string, string>>({});

  // Expenses
  const { data: expenses, setData: setExpenses, syncing: syncingExpenses } =
    useCloudModule<ExpenseTrackerState>('expenses', DEFAULT_EXPENSES);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCat, setExpCat] = useState('Food');
  const [expDate, setExpDate] = useState(() => getTodayDateKey());

  const filteredBookmarks = useMemo(() => {
    const q = bmSearch.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (bmCatFilter !== 'All' && b.category !== bmCatFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.url.toLowerCase().includes(q) ||
        (b.notes && b.notes.toLowerCase().includes(q))
      );
    });
  }, [bookmarks, bmSearch, bmCatFilter]);

  const handleAddBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    let cleanUrl = bmUrl.trim();
    if (!cleanUrl) return;
    if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = `https://${cleanUrl}`;
    const item: BookmarkItem = {
      id: `bm-${Date.now()}`,
      title: bmTitle.trim() || getHostname(cleanUrl),
      url: cleanUrl,
      category: bmCategory,
      notes: bmNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setBookmarks((prev) => [item, ...prev]);
    setBmTitle('');
    setBmUrl('');
    setBmNotes('');
    toast.success('Bookmark saved');
  };

  const exportBookmarksToNote = async () => {
    const lines = bookmarks.map(
      (b) => `- **[${b.title}](${b.url})** (${b.category})${b.notes ? ` — ${b.notes}` : ''}`
    );
    await onSaveToNote(
      `Saved Bookmarks · ${getTodayDateKey()}`,
      `# Bookmarks Collection (${bookmarks.length})\n\n${
        lines.length ? lines.join('\n') : '_No bookmarks saved_'
      }`,
      '🔖'
    );
  };

  const handleAddSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!snipTitle.trim() || !snipBody.trim()) return;
    const item: SnippetItem = {
      id: `sn-${Date.now()}`,
      title: snipTitle.trim(),
      kind: snipKind,
      body: snipBody,
      createdAt: new Date().toISOString(),
    };
    setSnippets((prev) => [item, ...prev]);
    setSnipTitle('');
    setSnipBody('');
    toast.success('Snippet saved');
  };

  const resolveSnippetBody = (snippet: SnippetItem): string => {
    const vars = extractVars(snippet.body);
    let out = snippet.body;
    for (const v of vars) {
      const val = varValues[`${snippet.id}:${v}`];
      if (val) {
        out = out.split(`{{${v}}}`).join(val);
      }
    }
    return out;
  };

  const currentMonthPrefix = getTodayDateKey().slice(0, 7);
  const monthlyStats = useMemo(() => {
    const monthEntries = expenses.entries.filter((e) =>
      e.date.startsWith(currentMonthPrefix)
    );
    const total = monthEntries.reduce((acc, cur) => acc + cur.amount, 0);
    const byCat = new Map<string, number>();
    for (const entry of monthEntries) {
      byCat.set(entry.category, (byCat.get(entry.category) ?? 0) + entry.amount);
    }
    const breakdown = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]);
    return { total, count: monthEntries.length, breakdown };
  }, [expenses.entries, currentMonthPrefix]);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(expAmount);
    if (!expTitle.trim() || Number.isNaN(num) || num <= 0) return;
    const entry: ExpenseEntry = {
      id: `ex-${Date.now()}`,
      title: expTitle.trim(),
      amount: Math.round(num * 100) / 100,
      category: expCat,
      date: expDate || getTodayDateKey(),
    };
    setExpenses((prev) => ({ ...prev, entries: [entry, ...prev.entries] }));
    setExpTitle('');
    setExpAmount('');
  };

  const exportExpensesCsv = () => {
    const header = 'Date,Title,Category,Amount';
    const rows = expenses.entries.map(
      (e) => `${e.date},"${e.title.replace(/"/g, '""')}",${e.category},${e.amount}`
    );
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expenses-${currentMonthPrefix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExpensesToNote = async () => {
    const rows = expenses.entries.slice(0, 40).map(
      (e) => `- ${e.date} · **${e.title}** (${e.category}): ${expenses.currency}${e.amount}`
    );
    await onSaveToNote(
      `Expense Summary · ${currentMonthPrefix}`,
      `# Expense Log (${currentMonthPrefix})\n\n- **Total Spent**: ${expenses.currency}${monthlyStats.total.toFixed(
        2
      )}\n- **Monthly Budget**: ${expenses.currency}${expenses.monthlyBudget}\n\n## Entries\n\n${
        rows.length ? rows.join('\n') : '_No entries_'
      }`,
      '💳'
    );
  };

  const isSyncing = syncingBookmarks || syncingSnippets || syncingExpenses;

  return (
    <div className="flex-1 h-full flex flex-col bg-[#f7f8fa] dark:bg-[#0f1117] overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/90 dark:bg-[#13151d]/90 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open menu"
            className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <PanelLeftIcon size={16} />
          </button>
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <PanelLeftIcon size={16} />
            </button>
          )}
          <BookmarkIcon size={16} className="hidden sm:block text-emerald-500 shrink-0" />
          <h1 className="max-sm:sr-only text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            Vault, Snippets &amp; Expenses
          </h1>
          <span className="text-[11px] text-zinc-400 hidden sm:inline">
            {isSyncing ? '· Syncing...' : '· Cloud Synced'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ToolGuideButton
            guideId={
              subTab === 'bookmarks'
                ? 'vault-bookmarks'
                : subTab === 'snippets'
                  ? 'vault-snippets'
                  : 'vault-expenses'
            }
          />
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/70 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('bookmarks')}
            className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap ${
              subTab === 'bookmarks'
                ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            Bookmarks
          </button>
          <button
            type="button"
            onClick={() => setSubTab('snippets')}
            className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap ${
              subTab === 'snippets'
                ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            Snippets
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap ${
              subTab === 'expenses'
                ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            Expenses
          </button>
        </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {subTab === 'bookmarks' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs text-indigo-900 dark:text-indigo-200">
                <GraduationCapIcon size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>
                  Want reading status, highlights &amp; spaced-repetition flashcards synced with these bookmarks?
                </span>
              </div>
              <button
                type="button"
                onClick={() => setView('study')}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shrink-0"
              >
                Open Read &amp; Study →
              </button>
            </div>
            <form
              onSubmit={handleAddBookmark}
              className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
            >
              <input
                type="text"
                value={bmUrl}
                onChange={(e) => setBmUrl(e.target.value)}
                placeholder="https://example.com"
                required
                className="sm:col-span-4 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
              />
              <input
                type="text"
                value={bmTitle}
                onChange={(e) => setBmTitle(e.target.value)}
                placeholder="Title (optional)"
                className="sm:col-span-3 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
              />
              <select
                value={bmCategory}
                onChange={(e) => setBmCategory(e.target.value)}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
              >
                {BOOKMARK_CATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={bmNotes}
                onChange={(e) => setBmNotes(e.target.value)}
                placeholder="Quick note..."
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
              >
                <PlusIcon size={13} />
                <span>Save</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center flex-wrap gap-1.5">
                {['All', ...BOOKMARK_CATS].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBmCatFilter(c)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                      bmCatFilter === c
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={bmSearch}
                  onChange={(e) => setBmSearch(e.target.value)}
                  placeholder="Search links..."
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161922] text-xs"
                />
                <button
                  type="button"
                  onClick={() => void exportBookmarksToNote()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161922] text-xs font-medium"
                >
                  <SaveIcon size={13} />
                  <span>Save to Note</span>
                </button>
              </div>
            </div>

            {filteredBookmarks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center text-xs text-zinc-400">
                Save useful websites, dashboards, tools, and research links above.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredBookmarks.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <a
                          href={b.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-indigo-500 flex items-center gap-1.5"
                        >
                          <span className="truncate">{b.title}</span>
                          <ExternalLinkIcon size={11} className="shrink-0" />
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setBookmarks((prev) => prev.filter((x) => x.id !== b.id))
                          }
                          className="text-zinc-400 hover:text-rose-500 shrink-0"
                        >
                          <TrashIcon size={12} />
                        </button>
                      </div>
                      <div className="text-[11px] text-indigo-500 mt-0.5 truncate">
                        {getHostname(b.url)}
                      </div>
                      {b.notes && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5 line-clamp-2">
                          {b.notes}
                        </p>
                      )}
                    </div>
                    <div className="text-[10px] text-zinc-400 flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                        {b.category}
                      </span>
                      <span>{new Date(b.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {subTab === 'snippets' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <form
              onSubmit={handleAddSnippet}
              className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-3"
            >
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={snipTitle}
                  onChange={(e) => setSnipTitle(e.target.value)}
                  placeholder="Snippet / AI prompt title..."
                  required
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                />
                <select
                  value={snipKind}
                  onChange={(e) => setSnipKind(e.target.value as SnippetItem['kind'])}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
                >
                  <option value="Prompt">AI Prompt</option>
                  <option value="Code">Code</option>
                  <option value="Email">Email</option>
                  <option value="SQL">SQL</option>
                  <option value="Shell">Shell</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  <PlusIcon size={13} />
                  <span>Add Snippet</span>
                </button>
              </div>
              <textarea
                value={snipBody}
                onChange={(e) => setSnipBody(e.target.value)}
                rows={3}
                required
                placeholder="Write reusable text or code. Tip: use {{variable}} placeholders for instant fill-in forms!"
                className="w-full p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs font-mono"
              />
            </form>

            <div className="space-y-3">
              {snippets.map((s) => {
                const vars = extractVars(s.body);
                const resolved = resolveSnippetBody(s);
                return (
                  <div
                    key={s.id}
                    className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 text-[10px] font-semibold">
                          {s.kind}
                        </span>
                        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {s.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(resolved);
                            toast.success('Copied to clipboard');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium hover:bg-indigo-600 hover:text-white transition-colors"
                        >
                          <CopyIcon size={11} />
                          <span>Copy</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onSaveToNote(s.title, resolved, '🧩')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium hover:border-indigo-400"
                        >
                          <SaveIcon size={11} />
                          <span>To Note</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSnippets((prev) => prev.filter((x) => x.id !== s.id))
                          }
                          className="p-1 text-zinc-400 hover:text-rose-500"
                        >
                          <TrashIcon size={12} />
                        </button>
                      </div>
                    </div>

                    {vars.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {vars.map((v) => (
                          <input
                            key={v}
                            type="text"
                            value={varValues[`${s.id}:${v}`] || ''}
                            onChange={(e) =>
                              setVarValues((prev) => ({
                                ...prev,
                                [`${s.id}:${v}`]: e.target.value,
                              }))
                            }
                            placeholder={`Fill {{${v}}}`}
                            className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/30 dark:bg-indigo-950/20 text-xs"
                          />
                        ))}
                      </div>
                    )}

                    <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-200 whitespace-pre-wrap overflow-x-auto">
                      {resolved}
                    </pre>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'expenses' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setView('finance')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Open Full Money & Subscriptions Hub →
              </button>
            </div>
            {/* Summary Banner */}
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <WalletIcon size={14} className="text-emerald-500" />
                  <span>Spent this month ({currentMonthPrefix})</span>
                </div>
                <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
                  {expenses.currency}
                  {monthlyStats.total.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                  <span className="text-xs font-normal text-zinc-400 ml-2">
                    / {expenses.currency}
                    {expenses.monthlyBudget.toLocaleString()} budget
                  </span>
                </div>
                <div className="w-64 max-w-full h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 mt-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      monthlyStats.total > expenses.monthlyBudget
                        ? 'bg-rose-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        expenses.monthlyBudget > 0
                          ? (monthlyStats.total / expenses.monthlyBudget) * 100
                          : 0
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={expenses.currency}
                  onChange={(e) =>
                    setExpenses((prev) => ({
                      ...prev,
                      currency: e.target.value as ExpenseTrackerState['currency'],
                    }))
                  }
                  className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
                >
                  <option value="₹">₹ INR</option>
                  <option value="$">$ USD</option>
                  <option value="€">€ EUR</option>
                  <option value="£">£ GBP</option>
                </select>
                <input
                  type="number"
                  value={expenses.monthlyBudget}
                  onChange={(e) =>
                    setExpenses((prev) => ({
                      ...prev,
                      monthlyBudget: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-28 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                  title="Monthly budget"
                />
                <button
                  type="button"
                  onClick={exportExpensesCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs"
                >
                  <DownloadIcon size={12} />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => void exportExpensesToNote()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                >
                  <SaveIcon size={12} />
                  <span>Save Summary</span>
                </button>
              </div>
            </div>

            <form
              onSubmit={handleAddExpense}
              className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Expense title..."
                required
                className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
              />
              <input
                type="number"
                step="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount"
                required
                className="w-28 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
              />
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
              >
                {EXPENSE_CATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                <PlusIcon size={13} />
                <span>Log Expense</span>
              </button>
            </form>

            {monthlyStats.breakdown.length > 0 && (
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-2">
                <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  Category Breakdown
                </h3>
                {monthlyStats.breakdown.map(([cat, amt]) => (
                  <div key={cat} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>{cat}</span>
                      <span className="font-medium tabular-nums">
                        {expenses.currency}
                        {amt.toFixed(2)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full"
                        style={{
                          width: `${
                            monthlyStats.total > 0
                              ? (amt / monthlyStats.total) * 100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {expenses.entries.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-400">
                  No expenses logged yet.
                </div>
              ) : (
                expenses.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {entry.title}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {entry.date} · {entry.category}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {expenses.currency}
                        {entry.amount.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpenses((prev) => ({
                            ...prev,
                            entries: prev.entries.filter((x) => x.id !== entry.id),
                          }))
                        }
                        className="text-zinc-400 hover:text-rose-500"
                      >
                        <TrashIcon size={12} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
