export type KanbanColumnId = 'backlog' | 'todo' | 'in_progress' | 'done';
export type KanbanPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface KanbanTask {
  id: string;
  title: string;
  column: KanbanColumnId;
  priority: KanbanPriority;
  dueDate?: string;
  tag?: string;
  createdAt: string;
}

export interface HabitItem {
  id: string;
  name: string;
  emoji: string;
  color: string;
  completedDates: string[]; // YYYY-MM-DD
}

export type TimeBlockCategory = 'deep' | 'meeting' | 'admin' | 'learning' | 'break';

export interface TimeBlockEntry {
  title: string;
  category: TimeBlockCategory;
}

export type TimeBlocksByDate = Record<string, Record<string, TimeBlockEntry>>;

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  category: string;
  notes?: string;
  createdAt: string;
  status?: 'unread' | 'reading' | 'done';
  isFavorite?: boolean;
  readMinutes?: number;
  highlights?: string[];
  finishedAt?: string;
}

export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

export interface FlashcardItem {
  id: string;
  deck: string;
  front: string;
  back: string;
  sourceNoteId?: number;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  dueDate: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  createdAt: string;
}

export interface FlashcardState {
  cards: FlashcardItem[];
  totalReviewed: number;
  streakDays: number;
  lastStudyDate?: string; // YYYY-MM-DD
}

export interface SnippetItem {
  id: string;
  title: string;
  kind: 'Prompt' | 'Code' | 'Email' | 'SQL' | 'Shell';
  body: string;
  createdAt: string;
}

export type TransactionType = 'expense' | 'income';
export type BillingCycle = 'monthly' | 'yearly' | 'quarterly' | 'weekly';

export interface ExpenseEntry {
  id: string;
  title: string;
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
  type?: TransactionType;
  paymentMethod?: string;
  notes?: string;
}

export interface SubscriptionItem {
  id: string;
  name: string;
  amount: number;
  cycle: BillingCycle;
  nextDueDate: string; // YYYY-MM-DD
  category: string;
  autoPay?: boolean;
  active: boolean;
  notes?: string;
}

export interface ExpenseTrackerState {
  currency: '₹' | '$' | '€' | '£';
  monthlyBudget: number;
  entries: ExpenseEntry[];
  categoryBudgets?: Record<string, number>;
  subscriptions?: SubscriptionItem[];
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_KANBAN_TASKS: KanbanTask[] = [
  {
    id: 'k-welcome-1',
    title: 'Explore your Daily Work OS Hub & Shortcuts (⌘K)',
    column: 'todo',
    priority: 'medium',
    tag: 'Setup',
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_HABITS: HabitItem[] = [
  {
    id: 'h-focus',
    name: '90-min Deep Work',
    emoji: '🎯',
    color: '#6366f1',
    completedDates: [],
  },
  {
    id: 'h-read',
    name: 'Read 20 mins',
    emoji: '📚',
    color: '#10b981',
    completedDates: [],
  },
  {
    id: 'h-review',
    name: 'Evening Review',
    emoji: '🌙',
    color: '#8b5cf6',
    completedDates: [],
  },
];

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [];
export const DEFAULT_SNIPPETS: SnippetItem[] = [
  {
    id: 's-meeting-summary',
    title: 'Executive Meeting Summary Prompt',
    kind: 'Prompt',
    body: 'Summarize the following {{meeting_type}} notes for {{audience}} into: 1) Key Decisions, 2) Action Items with owners, 3) Open Risks.\n\nNotes:\n{{notes}}',
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_EXPENSES: ExpenseTrackerState = {
  currency: '₹',
  monthlyBudget: 30000,
  entries: [],
  categoryBudgets: {},
  subscriptions: [],
};

export const DEFAULT_FLASHCARDS: FlashcardState = {
  cards: [
    {
      id: 'fc-welcome-sm2',
      deck: 'Getting Started',
      front: 'How does SM-2 spaced repetition schedule reviews?',
      back: 'Easy and Good ratings expand your review interval (1d → 6d → longer), while Again resets the card so you see tougher concepts more often.',
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      dueDate: getTodayDateKey(),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'fc-welcome-extract',
      deck: 'Getting Started',
      front: 'How can you auto-extract flashcards from your notes?',
      back: 'Write either "Q: Question" followed by "A: Answer" on the next line, or "Term :: Definition" on a single line, then click Auto-Extract from Notes.',
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      dueDate: getTodayDateKey(),
      createdAt: new Date().toISOString(),
    },
  ],
  totalReviewed: 0,
  streakDays: 0,
};
