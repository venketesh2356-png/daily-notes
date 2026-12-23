import { useMemo, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { useCloudModule } from '../../hooks/useCloudModule';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  DEFAULT_EXPENSES,
  getTodayDateKey,
  type BillingCycle,
  type ExpenseEntry,
  type ExpenseTrackerState,
  type SubscriptionItem,
  type TransactionType,
} from '../../types/workspace';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SaveIcon,
  SearchIcon,
  TrashIcon,
  WalletIcon,
} from '../ui/Icons';
import MobileMenuButton from '../ui/MobileMenuButton';

interface FinanceViewProps {
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
}

const EXPENSE_CATEGORIES = [
  'Food',
  'Groceries',
  'Bills',
  'Rent',
  'Travel',
  'Shopping',
  'Health',
  'Entertainment',
  'Software',
  'EMI',
  'Education',
  'Other',
] as const;

const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Dividends',
  'Refund',
  'Gift',
  'Other',
] as const;

const PAYMENT_METHODS = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Cash',
  'Net Banking',
] as const;

const CAT_COLORS: Record<string, string> = {
  Food: '#f97316',
  Groceries: '#22c55e',
  Bills: '#eab308',
  Rent: '#6366f1',
  Travel: '#0ea5e9',
  Shopping: '#ec4899',
  Health: '#ef4444',
  Entertainment: '#a855f7',
  Software: '#14b8a6',
  EMI: '#f43f5e',
  Education: '#3b82f6',
  Other: '#64748b',
};

const CYCLE_MONTHLY_DIVISOR: Record<BillingCycle, number> = {
  monthly: 1,
  yearly: 12,
  quarterly: 3,
  weekly: 12 / 52,
};

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

function formatShortMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'short' });
}

function advanceDateByCycle(dateStr: string, cycle: BillingCycle): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const next = new Date(y, (m || 1) - 1, d || 1);
  if (cycle === 'weekly') next.setDate(next.getDate() + 7);
  else if (cycle === 'monthly') next.setMonth(next.getMonth() + 1);
  else if (cycle === 'quarterly') next.setMonth(next.getMonth() + 3);
  else next.setFullYear(next.getFullYear() + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

function getDaysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = dateStr.split('-').map(Number);
  const due = new Date(y, (m || 1) - 1, d || 1);
  due.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / 86_400_000);
}

function formatMoney(currency: string, val: number): string {
  return `${currency}${val.toLocaleString(undefined, {
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function csvCell(val: string | number): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export default function FinanceView({ onSaveToNote }: FinanceViewProps) {
  const { data: state, setData: setState, syncing } =
    useCloudModule<ExpenseTrackerState>('expenses', DEFAULT_EXPENSES);

  const [subTab, setSubTab] = useState<'ledger' | 'subscriptions' | 'budgets'>(
    'ledger'
  );
  const [monthKey, setMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');

  // Quick-add transaction
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState<string>('Food');
  const [txMethod, setTxMethod] = useState<string>('UPI');
  const [txDate, setTxDate] = useState<string>(() => getTodayDateKey());

  // Ledger filters
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | TransactionType>('all');
  const [ledgerCatFilter, setLedgerCatFilter] = useState<string>('All');

  // Quick-add subscription
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCycle, setSubCycle] = useState<BillingCycle>('monthly');
  const [subDueDate, setSubDueDate] = useState<string>(() => getTodayDateKey());
  const [subCategory, setSubCategory] = useState<string>('Software');
  const [subAutoPay, setSubAutoPay] = useState(false);

  const entries = useMemo(() => state.entries ?? [], [state.entries]);
  const subscriptions = useMemo(
    () => state.subscriptions ?? [],
    [state.subscriptions]
  );
  const categoryBudgets = useMemo(
    () => state.categoryBudgets ?? {},
    [state.categoryBudgets]
  );

  const monthEntries = useMemo(
    () =>
      entries
        .filter((e) => e.date.startsWith(monthKey))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [entries, monthKey]
  );

  const stats = useMemo(() => {
    let spent = 0;
    let income = 0;
    const catTotals: Record<string, number> = {};

    for (const e of monthEntries) {
      const t = e.type ?? 'expense';
      if (t === 'income') {
        income += e.amount;
      } else {
        spent += e.amount;
        catTotals[e.category] = (catTotals[e.category] ?? 0) + e.amount;
      }
    }

    const catBreakdown = Object.entries(catTotals)
      .map(([category, amount]) => ({
        category,
        amount,
        pct: spent > 0 ? (amount / spent) * 100 : 0,
        color: CAT_COLORS[category] || '#64748b',
      }))
      .sort((a, b) => b.amount - a.amount);

    const net = income - spent;
    const savingsRate = income > 0 ? (net / income) * 100 : 0;
    const budgetPct =
      state.monthlyBudget > 0 ? (spent / state.monthlyBudget) * 100 : 0;

    return { spent, income, net, savingsRate, budgetPct, catTotals, catBreakdown };
  }, [monthEntries, state.monthlyBudget]);

  const sixMonthTrend = useMemo(() => {
    const months: Array<{ key: string; label: string; spent: number; income: number }> = [];
    for (let i = -5; i <= 0; i++) {
      const key = shiftMonthKey(monthKey, i);
      let spent = 0;
      let income = 0;
      for (const e of entries) {
        if (!e.date.startsWith(key)) continue;
        if ((e.type ?? 'expense') === 'income') income += e.amount;
        else spent += e.amount;
      }
      months.push({ key, label: formatShortMonth(key), spent, income });
    }
    const maxVal = Math.max(
      1,
      ...months.map((m) => Math.max(m.spent, m.income))
    );
    return { months, maxVal };
  }, [entries, monthKey]);

  const subStats = useMemo(() => {
    const active = subscriptions.filter((s) => s.active);
    const monthlyEquivalent = active.reduce(
      (sum, s) => sum + s.amount / CYCLE_MONTHLY_DIVISOR[s.cycle],
      0
    );
    const upcomingSoon = active
      .map((s) => ({ ...s, daysLeft: getDaysUntil(s.nextDueDate) }))
      .filter((s) => s.daysLeft <= 7)
      .sort((a, b) => a.daysLeft - b.daysLeft);
    return {
      activeCount: active.length,
      monthlyEquivalent,
      yearlyProjection: monthlyEquivalent * 12,
      upcomingSoon,
    };
  }, [subscriptions]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return monthEntries.filter((e) => {
      const t = e.type ?? 'expense';
      if (ledgerTypeFilter !== 'all' && t !== ledgerTypeFilter) return false;
      if (ledgerCatFilter !== 'All' && e.category !== ledgerCatFilter) return false;
      if (
        q &&
        !e.title.toLowerCase().includes(q) &&
        !e.category.toLowerCase().includes(q) &&
        !(e.paymentMethod && e.paymentMethod.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [monthEntries, ledgerSearch, ledgerTypeFilter, ledgerCatFilter]);

  const donutSegments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const result: Array<{
      category: string;
      amount: number;
      pct: number;
      color: string;
      dashArray: string;
      dashOffset: number;
    }> = [];
    let runningOffset = 0;
    for (const item of stats.catBreakdown) {
      const length = (item.pct / 100) * circumference;
      result.push({
        ...item,
        dashArray: `${length} ${Math.max(0, circumference - length)}`,
        dashOffset: -runningOffset,
      });
      runningOffset += length;
    }
    return result;
  }, [stats.catBreakdown]);

  const handleAddTransaction = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(txAmount);
    if (!txTitle.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid title and positive amount');
      return;
    }
    const entry: ExpenseEntry = {
      id: makeId('tx'),
      title: txTitle.trim(),
      amount: Math.round(amount * 100) / 100,
      category: txCategory,
      date: txDate || getTodayDateKey(),
      type: txType,
      paymentMethod: txMethod,
    };
    setState((prev) => ({
      ...prev,
      entries: [entry, ...(prev.entries ?? [])],
    }));
    setTxTitle('');
    setTxAmount('');
    toast.success(txType === 'income' ? 'Income logged' : 'Expense logged');
  };

  const handleDeleteEntry = (id: string) => {
    setState((prev) => ({
      ...prev,
      entries: (prev.entries ?? []).filter((e) => e.id !== id),
    }));
    toast.success('Transaction removed');
  };

  const handleAddSubscription = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(subAmount);
    if (!subName.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid name and positive amount');
      return;
    }
    const item: SubscriptionItem = {
      id: makeId('sub'),
      name: subName.trim(),
      amount: Math.round(amount * 100) / 100,
      cycle: subCycle,
      nextDueDate: subDueDate || getTodayDateKey(),
      category: subCategory,
      autoPay: subAutoPay,
      active: true,
    };
    setState((prev) => ({
      ...prev,
      subscriptions: [item, ...(prev.subscriptions ?? [])],
    }));
    setSubName('');
    setSubAmount('');
    toast.success(`Added recurring bill "${item.name}"`);
  };

  const handleMarkSubPaid = (sub: SubscriptionItem) => {
    const today = getTodayDateKey();
    const nextDue = advanceDateByCycle(sub.nextDueDate, sub.cycle);
    const expenseEntry: ExpenseEntry = {
      id: makeId('tx-sub'),
      title: `${sub.name} (${sub.cycle})`,
      amount: sub.amount,
      category: sub.category,
      date: today,
      type: 'expense',
      paymentMethod: sub.autoPay ? 'Credit Card' : 'UPI',
    };
    setState((prev) => ({
      ...prev,
      entries: [expenseEntry, ...(prev.entries ?? [])],
      subscriptions: (prev.subscriptions ?? []).map((s) =>
        s.id === sub.id ? { ...s, nextDueDate: nextDue } : s
      ),
    }));
    toast.success(`Logged "${sub.name}" · Next due ${nextDue}`);
  };

  const handleToggleSubActive = (id: string) => {
    setState((prev) => ({
      ...prev,
      subscriptions: (prev.subscriptions ?? []).map((s) =>
        s.id === id ? { ...s, active: !s.active } : s
      ),
    }));
  };

  const handleDeleteSub = (id: string) => {
    setState((prev) => ({
      ...prev,
      subscriptions: (prev.subscriptions ?? []).filter((s) => s.id !== id),
    }));
    toast.success('Subscription removed');
  };

  const handleSaveMonthlyBudget = () => {
    const val = Number(budgetDraft);
    if (!Number.isFinite(val) || val < 0) {
      toast.error('Enter a valid budget amount');
      return;
    }
    setState((prev) => ({ ...prev, monthlyBudget: val }));
    setEditingBudget(false);
    toast.success('Monthly budget updated');
  };

  const handleCategoryBudgetChange = (cat: string, raw: string) => {
    const num = Number(raw);
    setState((prev) => ({
      ...prev,
      categoryBudgets: {
        ...(prev.categoryBudgets ?? {}),
        [cat]: Number.isFinite(num) && num >= 0 ? num : 0,
      },
    }));
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Type', 'Title', 'Category', 'Payment Method', 'Amount'];
    const rows = monthEntries.map((e) => [
      csvCell(e.date),
      csvCell(e.type ?? 'expense'),
      csvCell(e.title),
      csvCell(e.category),
      csvCell(e.paymentMethod ?? ''),
      csvCell(e.amount),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-notes-money-${monthKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${monthEntries.length} rows to CSV`);
  };

  const handleSaveSummaryNote = async () => {
    const lines = [
      `## Monthly Money Summary — ${formatMonthLabel(monthKey)}`,
      '',
      `- **Total Spent:** ${formatMoney(state.currency, stats.spent)} (Budget: ${formatMoney(state.currency, state.monthlyBudget)} · ${stats.budgetPct.toFixed(1)}%)`,
      `- **Total Income:** ${formatMoney(state.currency, stats.income)}`,
      `- **Net Cashflow:** ${formatMoney(state.currency, stats.net)}${stats.income > 0 ? ` (${stats.savingsRate.toFixed(1)}% saved)` : ''}`,
      `- **Active Subscriptions:** ${subStats.activeCount} (${formatMoney(state.currency, subStats.monthlyEquivalent)}/mo equivalent)`,
      '',
      '### Spend by Category',
      ...(stats.catBreakdown.length > 0
        ? stats.catBreakdown.map(
            (c) =>
              `- **${c.category}:** ${formatMoney(state.currency, c.amount)} (${c.pct.toFixed(1)}%)`
          )
        : ['- No expenses recorded for this month yet.']),
      '',
      '### Recent Transactions',
      ...(monthEntries.slice(0, 20).map(
        (e) =>
          `- \`${e.date}\` · ${(e.type ?? 'expense') === 'income' ? '+' : '-'}${formatMoney(state.currency, e.amount)} — **${e.title}** (${e.category})`
      )),
    ];
    await onSaveToNote(
      `Money Summary — ${formatMonthLabel(monthKey)}`,
      lines.join('\n'),
      '💰'
    );
  };

  const budgetBarColor =
    stats.budgetPct >= 100
      ? 'bg-rose-500'
      : stats.budgetPct >= 80
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const currentTypeCategories =
    txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const allLedgerCategories = useMemo(() => {
    const set = new Set<string>(EXPENSE_CATEGORIES);
    INCOME_CATEGORIES.forEach((c) => set.add(c));
    monthEntries.forEach((e) => set.add(e.category));
    return ['All', ...Array.from(set)];
  }, [monthEntries]);

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-[#f8f9fb] dark:bg-[#0f1117]">
      {/* Header */}
      <header className="px-4 sm:px-6 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <MobileMenuButton />
          <div className="w-9 h-9 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <WalletIcon size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                Money & Subscriptions
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                {syncing ? 'Saving...' : 'Synced'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              Track daily expenses, income, monthly budgets & recurring bills
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToolGuideButton
            guideId={
              subTab === 'ledger'
                ? 'finance-ledger'
                : subTab === 'subscriptions'
                  ? 'finance-subscriptions'
                  : 'finance-budgets'
            }
          />
          {/* Month Switcher */}
          <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              title="Previous month"
            >
              <ChevronLeftIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => setMonthKey(getCurrentMonthKey())}
              className="px-2 py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200 min-w-[92px] text-center"
              title="Jump to current month"
            >
              {formatMonthLabel(monthKey)}
            </button>
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              title="Next month"
            >
              <ChevronRightIcon size={14} />
            </button>
          </div>

          {/* Currency */}
          <select
            value={state.currency}
            onChange={(e) =>
              setState((prev) => ({
                ...prev,
                currency: e.target.value as ExpenseTrackerState['currency'],
              }))
            }
            className="px-2 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-800 dark:text-zinc-200"
          >
            <option value="₹">₹ INR</option>
            <option value="$">$ USD</option>
            <option value="€">€ EUR</option>
            <option value="£">£ GBP</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <DownloadIcon size={13} />
            <span className="hidden sm:inline">CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveSummaryNote()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            <SaveIcon size={13} />
            <span className="hidden sm:inline">Save Summary</span>
          </button>
        </div>
      </header>

      {/* Scrollable Workspace Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Total Spent & Budget */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <span>Total Spent</span>
              {!editingBudget ? (
                <button
                  type="button"
                  onClick={() => {
                    setBudgetDraft(String(state.monthlyBudget));
                    setEditingBudget(true);
                  }}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Edit budget
                </button>
              ) : null}
            </div>
            <div className="text-xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
              {formatMoney(state.currency, stats.spent)}
            </div>
            {editingBudget ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  className="w-24 px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-transparent"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSaveMonthlyBudget}
                  className="px-2 py-1 text-[11px] rounded bg-indigo-600 text-white"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBudget(false)}
                  className="px-1.5 py-1 text-[11px] text-zinc-400"
                >
                  ×
                </button>
              </div>
            ) : (
              <>
                <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${budgetBarColor}`}
                    style={{ width: `${Math.min(100, stats.budgetPct)}%` }}
                  />
                </div>
                <div className="text-[11px] text-zinc-400 tabular-nums">
                  {stats.budgetPct.toFixed(0)}% of{' '}
                  {formatMoney(state.currency, state.monthlyBudget)} budget
                </div>
              </>
            )}
          </div>

          {/* Total Income */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-2">
            <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Total Income
            </div>
            <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatMoney(state.currency, stats.income)}
            </div>
            <div className="text-[11px] text-zinc-400">
              {monthEntries.filter((e) => (e.type ?? 'expense') === 'income').length}{' '}
              income entries in {formatShortMonth(monthKey)}
            </div>
          </div>

          {/* Net Cashflow / Savings */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-2">
            <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Net Cashflow
            </div>
            <div
              className={`text-xl font-bold tabular-nums ${
                stats.net >= 0
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {stats.net >= 0 ? '+' : '-'}
              {formatMoney(state.currency, Math.abs(stats.net))}
            </div>
            <div className="text-[11px] text-zinc-400 tabular-nums">
              {stats.income > 0
                ? `${stats.savingsRate.toFixed(1)}% savings rate`
                : 'Log income to track savings rate'}
            </div>
          </div>

          {/* Recurring Bills */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <span>Recurring Bills / mo</span>
              {subStats.upcomingSoon.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                  {subStats.upcomingSoon.length} due soon
                </span>
              )}
            </div>
            <div className="text-xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
              {formatMoney(state.currency, Math.round(subStats.monthlyEquivalent))}
            </div>
            <div className="text-[11px] text-zinc-400 tabular-nums">
              {subStats.activeCount} active ·{' '}
              {formatMoney(state.currency, Math.round(subStats.yearlyProjection))}/yr
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="inline-flex items-center p-1 rounded-xl bg-zinc-200/60 dark:bg-[#161922] border border-zinc-200/70 dark:border-zinc-800">
          {(
            [
              { id: 'ledger', label: 'Overview & Ledger' },
              {
                id: 'subscriptions',
                label: `Subscriptions${subStats.upcomingSoon.length > 0 ? ` (${subStats.upcomingSoon.length} due)` : ''}`,
              },
              { id: 'budgets', label: 'Category Budgets' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                subTab === t.id
                  ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW & LEDGER */}
        {subTab === 'ledger' && (
          <div className="space-y-5">
            {/* Quick-Add Transaction Form */}
            <form
              onSubmit={handleAddTransaction}
              className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-zinc-100 dark:bg-[#0f1117] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('expense');
                      setTxCategory('Food');
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      txType === 'expense'
                        ? 'bg-rose-600 text-white'
                        : 'text-zinc-500'
                    }`}
                  >
                    − Expense
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('income');
                      setTxCategory('Salary');
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      txType === 'income'
                        ? 'bg-emerald-600 text-white'
                        : 'text-zinc-500'
                    }`}
                  >
                    + Income
                  </button>
                </div>
                <span className="text-[11px] text-zinc-400">
                  Quick Log Transaction
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <input
                  type="text"
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  placeholder={
                    txType === 'income'
                      ? 'e.g. Monthly Salary'
                      : 'e.g. Lunch, Uber, Rent...'
                  }
                  required
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder={`Amount (${state.currency})`}
                  required
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 tabular-nums"
                />
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                >
                  {currentTypeCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={txMethod}
                  onChange={(e) => setTxMethod(e.target.value)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                    title="Add transaction"
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>
              </div>
            </form>

            {/* Charts Row: Category Donut + 6-Month Cashflow Trend */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Category Spend Donut */}
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Spend Breakdown · {formatMonthLabel(monthKey)}
                  </h2>
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 tabular-nums">
                    {formatMoney(state.currency, stats.spent)}
                  </span>
                </div>

                {stats.catBreakdown.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-400">
                    No expenses recorded for {formatMonthLabel(monthKey)} yet.
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center gap-6">
                    <svg viewBox="0 0 140 140" className="w-36 h-36 shrink-0 -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r="56"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="16"
                        className="text-zinc-100 dark:text-zinc-800"
                      />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.category}
                          cx="70"
                          cy="70"
                          r="56"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="16"
                          strokeDasharray={seg.dashArray}
                          strokeDashoffset={seg.dashOffset}
                        />
                      ))}
                    </svg>

                    <div className="flex-1 w-full space-y-2 max-h-44 overflow-y-auto pr-1">
                      {stats.catBreakdown.map((item) => (
                        <div key={item.category} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-200 font-medium">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              {item.category}
                            </span>
                            <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                              {formatMoney(state.currency, item.amount)} ·{' '}
                              {item.pct.toFixed(0)}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${item.pct}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 6-Month Trend */}
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    6-Month Cashflow Trend
                  </h2>
                  <div className="flex items-center gap-3 text-[10px] text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                      Income
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-rose-500" />
                      Spent
                    </span>
                  </div>
                </div>

                <div className="h-40 flex items-end justify-between gap-2 pt-4">
                  {sixMonthTrend.months.map((m) => {
                    const incH = (m.income / sixMonthTrend.maxVal) * 100;
                    const expH = (m.spent / sixMonthTrend.maxVal) * 100;
                    const active = m.key === monthKey;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setMonthKey(m.key)}
                        className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group"
                        title={`${formatMonthLabel(m.key)}: +${formatMoney(state.currency, m.income)} / -${formatMoney(state.currency, m.spent)}`}
                      >
                        <div className="w-full flex-1 flex items-end justify-center gap-1">
                          <div
                            className="w-3 sm:w-4 rounded-t bg-emerald-500/85 group-hover:bg-emerald-500 transition-all"
                            style={{ height: `${Math.max(m.income > 0 ? 4 : 0, incH)}%` }}
                          />
                          <div
                            className="w-3 sm:w-4 rounded-t bg-rose-500/85 group-hover:bg-rose-500 transition-all"
                            style={{ height: `${Math.max(m.spent > 0 ? 4 : 0, expH)}%` }}
                          />
                        </div>
                        <span
                          className={`text-[10px] font-medium ${
                            active
                              ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                              : 'text-zinc-400'
                          }`}
                        >
                          {m.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Transaction Ledger */}
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Transactions ({filteredLedger.length})
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <SearchIcon
                      size={12}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400"
                    />
                    <input
                      type="text"
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Filter..."
                      className="pl-7 pr-2.5 py-1 w-36 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                    />
                  </div>
                  <select
                    value={ledgerTypeFilter}
                    onChange={(e) =>
                      setLedgerTypeFilter(e.target.value as 'all' | TransactionType)
                    }
                    className="px-2 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                  >
                    <option value="all">All types</option>
                    <option value="expense">Expenses</option>
                    <option value="income">Income</option>
                  </select>
                  <select
                    value={ledgerCatFilter}
                    onChange={(e) => setLedgerCatFilter(e.target.value)}
                    className="px-2 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                  >
                    {allLedgerCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredLedger.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-400">
                  No transactions match this view.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredLedger.map((e) => {
                    const isIncome = (e.type ?? 'expense') === 'income';
                    return (
                      <div
                        key={e.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-[#1c2030]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: isIncome
                                ? '#10b981'
                                : CAT_COLORS[e.category] || '#64748b',
                            }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {e.title}
                            </div>
                            <div className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-1.5">
                              <span>{e.category}</span>
                              {e.paymentMethod && <span>· {e.paymentMethod}</span>}
                              <span>· {e.date}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              isIncome
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {isIncome ? '+' : '−'}
                            {formatMoney(state.currency, e.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(e.id)}
                            title="Delete transaction"
                            className="p-1 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <TrashIcon size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SUBSCRIPTIONS & RECURRING BILLS */}
        {subTab === 'subscriptions' && (
          <div className="space-y-4">
            {/* Due Soon / Overdue Alert Banner */}
            {subStats.upcomingSoon.length > 0 && (
              <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangleIcon size={15} />
                  <span>
                    {subStats.upcomingSoon.length} recurring{' '}
                    {subStats.upcomingSoon.length === 1 ? 'bill is' : 'bills are'}{' '}
                    overdue or due within 7 days
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {subStats.upcomingSoon.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#161922] border border-amber-200/80 dark:border-amber-900/50"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {sub.name}
                        </div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">
                          {formatMoney(state.currency, sub.amount)} ·{' '}
                          {sub.daysLeft < 0
                            ? `${Math.abs(sub.daysLeft)}d overdue`
                            : sub.daysLeft === 0
                              ? 'Due today'
                              : `In ${sub.daysLeft}d`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMarkSubPaid(sub)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0"
                      >
                        Pay & Log
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Add Subscription Form */}
            <form
              onSubmit={handleAddSubscription}
              className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-3"
            >
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Add Subscription / Recurring Bill
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <input
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g. Netflix, Wi-Fi, Rent, SIP..."
                  required
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={subAmount}
                  onChange={(e) => setSubAmount(e.target.value)}
                  placeholder={`Amount (${state.currency})`}
                  required
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] tabular-nums"
                />
                <select
                  value={subCycle}
                  onChange={(e) => setSubCycle(e.target.value as BillingCycle)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="weekly">Weekly</option>
                </select>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={subDueDate}
                    onChange={(e) => setSubDueDate(e.target.value)}
                    title="Next renewal / due date"
                    className="flex-1 min-w-0 px-2 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                    title="Add subscription"
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subAutoPay}
                  onChange={(e) => setSubAutoPay(e.target.checked)}
                  className="rounded border-zinc-300 text-indigo-600"
                />
                <span>Auto-pay enabled</span>
              </label>
            </form>

            {/* Subscription Cards */}
            {subscriptions.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] p-10 text-center space-y-2">
                <CalendarIcon size={24} className="mx-auto text-zinc-400" />
                <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  No subscriptions tracked yet
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Add rent, Wi-Fi, OTT, SaaS tools, or EMIs to see your monthly commitment and renewal alerts.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {subscriptions
                  .slice()
                  .sort((a, b) =>
                    a.active !== b.active
                      ? a.active
                        ? -1
                        : 1
                      : a.nextDueDate.localeCompare(b.nextDueDate)
                  )
                  .map((sub) => {
                    const daysLeft = getDaysUntil(sub.nextDueDate);
                    const monthlyEq =
                      sub.amount / CYCLE_MONTHLY_DIVISOR[sub.cycle];
                    const dueBadge = !sub.active
                      ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      : daysLeft < 0
                        ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                        : daysLeft <= 7
                          ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300';

                    return (
                      <div
                        key={sub.id}
                        className={`rounded-2xl border p-4 space-y-3 bg-white dark:bg-[#161922] ${
                          sub.active
                            ? 'border-zinc-200/80 dark:border-zinc-800'
                            : 'border-zinc-200/50 dark:border-zinc-800/50 opacity-65'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {sub.name}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              {sub.category} · {sub.cycle}
                              {sub.autoPay ? ' · Auto-pay' : ''}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${dueBadge}`}
                          >
                            {!sub.active
                              ? 'Paused'
                              : daysLeft < 0
                                ? `${Math.abs(daysLeft)}d overdue`
                                : daysLeft === 0
                                  ? 'Due today'
                                  : `Due in ${daysLeft}d`}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between">
                          <div className="text-lg font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                            {formatMoney(state.currency, sub.amount)}
                            <span className="text-[11px] font-normal text-zinc-400 ml-1">
                              /{sub.cycle === 'yearly' ? 'yr' : sub.cycle === 'quarterly' ? 'qtr' : sub.cycle === 'weekly' ? 'wk' : 'mo'}
                            </span>
                          </div>
                          {sub.cycle !== 'monthly' && (
                            <span className="text-[11px] text-zinc-400 tabular-nums">
                              ≈ {formatMoney(state.currency, Math.round(monthlyEq))}/mo
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-zinc-400">
                          Next due: {sub.nextDueDate}
                        </div>

                        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleMarkSubPaid(sub)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                          >
                            <CheckIcon size={12} />
                            <span>Mark Paid & Log</span>
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleSubActive(sub.id)}
                              title={sub.active ? 'Pause subscription' : 'Resume subscription'}
                              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            >
                              {sub.active ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSub(sub.id)}
                              title="Delete subscription"
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <TrashIcon size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CATEGORY BUDGETS */}
        {subTab === 'budgets' && (
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Category Monthly Limits
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Set optional spending caps per category for {formatMonthLabel(monthKey)}. Leave 0 for no cap.
                </p>
              </div>
              <span className="text-xs text-zinc-400 tabular-nums">
                Total allocated:{' '}
                {formatMoney(
                  state.currency,
                  Object.values(categoryBudgets).reduce((a, b) => a + (b || 0), 0)
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {EXPENSE_CATEGORIES.map((cat) => {
                const spent = stats.catTotals[cat] ?? 0;
                const cap = categoryBudgets[cat] ?? 0;
                const pct = cap > 0 ? (spent / cap) * 100 : 0;
                const barClass =
                  cap === 0
                    ? 'bg-zinc-300 dark:bg-zinc-700'
                    : pct >= 100
                      ? 'bg-rose-500'
                      : pct >= 80
                        ? 'bg-amber-500'
                        : 'bg-emerald-500';
                return (
                  <div
                    key={cat}
                    className="p-3.5 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0f1117] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: CAT_COLORS[cat] || '#64748b' }}
                        />
                        {cat}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-zinc-400">{state.currency}</span>
                        <input
                          type="number"
                          min="0"
                          value={cap === 0 ? '' : cap}
                          onChange={(e) => handleCategoryBudgetChange(cat, e.target.value)}
                          placeholder="0 (no cap)"
                          className="w-24 px-2 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161922] text-right tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-zinc-200/70 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barClass}`}
                        style={{
                          width: `${cap > 0 ? Math.min(100, pct) : spent > 0 ? 100 : 0}%`,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                      <span>Spent: {formatMoney(state.currency, spent)}</span>
                      <span>
                        {cap > 0
                          ? spent > cap
                            ? `Over by ${formatMoney(state.currency, spent - cap)}`
                            : `${formatMoney(state.currency, cap - spent)} left (${pct.toFixed(0)}%)`
                          : 'No limit set'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
