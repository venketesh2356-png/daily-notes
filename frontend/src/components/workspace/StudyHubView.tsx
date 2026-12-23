import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import { useCloudModule } from '../../hooks/useCloudModule';
import type { Note } from '../../types';
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_FLASHCARDS,
  getTodayDateKey,
  type BookmarkItem,
  type FlashcardItem,
  type FlashcardRating,
  type FlashcardState,
} from '../../types/workspace';
import {
  diffDaysFromToday,
  makeStudyId,
  previewNextIntervals,
  scheduleFlashcard,
  updateStudyStreak,
} from '../../utils/studyEngine';
import { ToolGuideButton } from '../ui/ToolGuide';
import SmartFlashcardsModal from './SmartFlashcardsModal';
import {
  BookmarkIcon,
  BookOpenIcon,
  CheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FlameIcon,
  GraduationCapIcon,
  PanelLeftIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SaveIcon,
  SearchIcon,
  SparklesIcon,
  StarIcon,
  TrashIcon,
  XIcon,
} from '../ui/Icons';

interface StudyHubViewProps {
  notes: Note[];
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
}

type StudyTab = 'flashcards' | 'readlater';
type ReadStatus = 'unread' | 'reading' | 'done';
type ReadFilter = 'all' | ReadStatus | 'favorites';

const BOOKMARK_CATS = ['Reading', 'Work', 'Learning', 'Tools', 'Design', 'Finance'];

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function StudyHubView({ notes, onSaveToNote }: StudyHubViewProps) {
  const { sidebarCollapsed, toggleSidebar, setMobileSidebarOpen } = useUIStore();
  const [tab, setTab] = useState<StudyTab>('flashcards');

  const todayKey = useMemo(() => getTodayDateKey(), []);

  const {
    data: flashState,
    setData: setFlashState,
    syncing: syncingFlash,
  } = useCloudModule<FlashcardState>('flashcards', DEFAULT_FLASHCARDS);

  const {
    data: bookmarks,
    setData: setBookmarks,
    syncing: syncingBookmarks,
  } = useCloudModule<BookmarkItem[]>('bookmarks', DEFAULT_BOOKMARKS);

  // Flashcards state
  const [selectedDeck, setSelectedDeck] = useState<string>('All');
  const [cardSearch, setCardSearch] = useState('');
  const [newDeck, setNewDeck] = useState('General');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [extractModalOpen, setExtractModalOpen] = useState(false);

  // Interactive Study Session state
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionQueue, setSessionQueue] = useState<string[]>([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [sessionCounts, setSessionCounts] = useState<Record<FlashcardRating, number>>({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });

  // Read-Later state
  const [bmUrl, setBmUrl] = useState('');
  const [bmTitle, setBmTitle] = useState('');
  const [bmCategory, setBmCategory] = useState('Reading');
  const [bmMinutes, setBmMinutes] = useState('');
  const [bmNotes, setBmNotes] = useState('');
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [readCatFilter, setReadCatFilter] = useState('All');
  const [readSearch, setReadSearch] = useState('');
  const [highlightDrafts, setHighlightDrafts] = useState<Record<string, string>>({});
  const [openHighlightId, setOpenHighlightId] = useState<string | null>(null);

  const cards = flashState.cards;

  const decks = useMemo(() => {
    const names = new Set<string>();
    for (const c of cards) {
      if (c.deck.trim()) names.add(c.deck.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [cards]);

  const cardById = useMemo(() => {
    const map = new Map<string, FlashcardItem>();
    for (const c of cards) map.set(c.id, c);
    return map;
  }, [cards]);

  const dueCards = useMemo(
    () => cards.filter((c) => c.dueDate <= todayKey),
    [cards, todayKey]
  );

  const dueInSelectedDeck = useMemo(
    () =>
      dueCards.filter(
        (c) => selectedDeck === 'All' || c.deck === selectedDeck
      ),
    [dueCards, selectedDeck]
  );

  const cardsInSelectedDeck = useMemo(
    () =>
      cards.filter((c) => selectedDeck === 'All' || c.deck === selectedDeck),
    [cards, selectedDeck]
  );

  const filteredCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    return cardsInSelectedDeck.filter((c) => {
      if (!q) return true;
      return (
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        c.deck.toLowerCase().includes(q)
      );
    });
  }, [cardsInSelectedDeck, cardSearch]);

  const masteredCount = useMemo(
    () => cards.filter((c) => c.intervalDays >= 7).length,
    [cards]
  );

  const activeCard =
    sessionActive && !sessionDone
      ? cardById.get(sessionQueue[sessionIndex]) ?? null
      : null;

  const ratingPreviews = useMemo(
    () => (activeCard ? previewNextIntervals(activeCard, todayKey) : null),
    [activeCard, todayKey]
  );

  const startSession = useCallback((ids: string[]) => {
    if (ids.length === 0) {
      toast('No cards available to study in this deck.');
      return;
    }
    setSessionQueue(ids);
    setSessionIndex(0);
    setShowAnswer(false);
    setSessionDone(false);
    setSessionCounts({ again: 0, hard: 0, good: 0, easy: 0 });
    setSessionActive(true);
  }, []);

  const exitSession = useCallback(() => {
    setSessionActive(false);
    setSessionDone(false);
    setShowAnswer(false);
    setSessionQueue([]);
    setSessionIndex(0);
  }, []);

  const handleRateCard = useCallback(
    (rating: FlashcardRating) => {
      if (!activeCard) return;
      const updatedCard = scheduleFlashcard(activeCard, rating, todayKey);
      setFlashState((prev) => {
        const streak = updateStudyStreak(prev, todayKey);
        return {
          ...prev,
          cards: prev.cards.map((c) => (c.id === activeCard.id ? updatedCard : c)),
          totalReviewed: prev.totalReviewed + 1,
          streakDays: streak.streakDays,
          lastStudyDate: streak.lastStudyDate,
        };
      });
      setSessionCounts((prev) => ({ ...prev, [rating]: prev[rating] + 1 }));
      setShowAnswer(false);
      if (sessionIndex + 1 >= sessionQueue.length) {
        setSessionDone(true);
      } else {
        setSessionIndex((idx) => idx + 1);
      }
    },
    [activeCard, todayKey, setFlashState, sessionIndex, sessionQueue.length]
  );

  // Keyboard shortcuts during study session: Space to flip, 1-4 to rate
  useEffect(() => {
    if (!sessionActive || sessionDone || tab !== 'flashcards') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setShowAnswer((v) => !v);
      } else if (showAnswer) {
        if (e.key === '1') {
          e.preventDefault();
          handleRateCard('again');
        } else if (e.key === '2') {
          e.preventDefault();
          handleRateCard('hard');
        } else if (e.key === '3') {
          e.preventDefault();
          handleRateCard('good');
        } else if (e.key === '4') {
          e.preventDefault();
          handleRateCard('easy');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionActive, sessionDone, tab, showAnswer, handleRateCard]);

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    const front = newFront.trim();
    const back = newBack.trim();
    if (!front || !back) return;
    const deck = newDeck.trim() || 'General';
    const card: FlashcardItem = {
      id: makeStudyId('fc'),
      deck,
      front,
      back,
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      dueDate: todayKey,
      createdAt: new Date().toISOString(),
    };
    setFlashState((prev) => ({
      ...prev,
      cards: [card, ...prev.cards],
    }));
    setNewFront('');
    setNewBack('');
    toast.success(`Added flashcard to "${deck}"`);
  };

  const handleDeleteCard = (id: string) => {
    setFlashState((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== id),
    }));
  };

  const handleExtractFromNotes = () => {
    setExtractModalOpen(true);
  };

  const handleExportDeckToNote = async () => {
    const list = cardsInSelectedDeck;
    const heading =
      selectedDeck === 'All' ? 'All Flashcards' : `Deck: ${selectedDeck}`;
    const body = list.length
      ? list.map((c) => `**Q:** ${c.front}\n**A:** ${c.back}`).join('\n\n')
      : '_No cards in this deck yet._';
    await onSaveToNote(
      `${heading} · ${todayKey}`,
      `# ${heading} (${list.length} cards)\n\n${body}`,
      '🎓'
    );
  };

  // Read-Later stats & filtering
  const readStats = useMemo(() => {
    let unread = 0;
    let reading = 0;
    let done = 0;
    let highlights = 0;
    for (const b of bookmarks) {
      const st: ReadStatus = b.status ?? 'unread';
      if (st === 'done') done += 1;
      else if (st === 'reading') reading += 1;
      else unread += 1;
      highlights += b.highlights?.length ?? 0;
    }
    return { unread, reading, done, highlights };
  }, [bookmarks]);

  const filteredBookmarks = useMemo(() => {
    const q = readSearch.trim().toLowerCase();
    return bookmarks.filter((b) => {
      const st: ReadStatus = b.status ?? 'unread';
      if (readFilter === 'favorites' && !b.isFavorite) return false;
      if (readFilter !== 'all' && readFilter !== 'favorites' && st !== readFilter) {
        return false;
      }
      if (readCatFilter !== 'All' && b.category !== readCatFilter) return false;
      if (!q) return true;
      const inHighlights = (b.highlights ?? []).some((h) =>
        h.toLowerCase().includes(q)
      );
      return (
        b.title.toLowerCase().includes(q) ||
        b.url.toLowerCase().includes(q) ||
        (b.notes?.toLowerCase().includes(q) ?? false) ||
        inHighlights
      );
    });
  }, [bookmarks, readFilter, readCatFilter, readSearch]);

  const handleAddBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    let cleanUrl = bmUrl.trim();
    if (!cleanUrl) return;
    if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = `https://${cleanUrl}`;
    const parsedMin = Number.parseInt(bmMinutes, 10);
    const item: BookmarkItem = {
      id: makeStudyId('bm'),
      title: bmTitle.trim() || getHostname(cleanUrl),
      url: cleanUrl,
      category: bmCategory,
      notes: bmNotes.trim() || undefined,
      status: 'unread',
      isFavorite: false,
      readMinutes: !Number.isNaN(parsedMin) && parsedMin > 0 ? parsedMin : undefined,
      highlights: [],
      createdAt: new Date().toISOString(),
    };
    setBookmarks((prev) => [item, ...prev]);
    setBmUrl('');
    setBmTitle('');
    setBmMinutes('');
    setBmNotes('');
    toast.success('Added to Read-Later queue');
  };

  const updateBookmarkStatus = (id: string, status: ReadStatus) => {
    setBookmarks((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              status,
              finishedAt: status === 'done' ? new Date().toISOString() : undefined,
            }
          : b
      )
    );
  };

  const toggleBookmarkFavorite = (id: string) => {
    setBookmarks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, isFavorite: !b.isFavorite } : b))
    );
  };

  const handleAddHighlight = (id: string) => {
    const text = (highlightDrafts[id] ?? '').trim();
    if (!text) return;
    setBookmarks((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, highlights: [...(b.highlights ?? []), text] } : b
      )
    );
    setHighlightDrafts((prev) => ({ ...prev, [id]: '' }));
  };

  const handleDeleteHighlight = (id: string, index: number) => {
    setBookmarks((prev) =>
      prev.map((b) =>
        b.id === id
          ? { ...b, highlights: (b.highlights ?? []).filter((_, idx) => idx !== index) }
          : b
      )
    );
  };

  const handleMakeLiteratureNote = async (b: BookmarkItem) => {
    const hlSection =
      b.highlights && b.highlights.length > 0
        ? `\n## Highlights & Quotes\n\n${b.highlights.map((h) => `> ${h}`).join('\n\n')}\n`
        : '';
    const notesSection = b.notes ? `\n## Key Takeaways\n\n${b.notes}\n` : '';
    await onSaveToNote(
      b.title,
      `# ${b.title}\n\n- **Source**: [${getHostname(b.url)}](${b.url})\n- **Category**: ${b.category}\n- **Status**: ${(b.status ?? 'unread').toUpperCase()}${b.readMinutes ? `\n- **Est. Read**: ${b.readMinutes} min` : ''}\n${notesSection}${hlSection}`,
      '📖'
    );
  };

  const handleMakeFlashcardFromBookmark = (b: BookmarkItem) => {
    const back =
      (b.highlights && b.highlights[0]) ||
      b.notes ||
      `Key takeaway from ${getHostname(b.url)}`;
    setNewDeck(b.category || 'Reading');
    setNewFront(b.title);
    setNewBack(back);
    setTab('flashcards');
    setSessionActive(false);
    toast.success('Prefilled flashcard form — review & save');
  };

  const handleExportReadingList = async () => {
    const lines = bookmarks.map((b) => {
      const st = (b.status ?? 'unread').toUpperCase();
      const extra = b.readMinutes ? ` · ${b.readMinutes}m` : '';
      return `- [${st}] **[${b.title}](${b.url})** (${b.category}${extra})${b.notes ? ` — ${b.notes}` : ''}`;
    });
    await onSaveToNote(
      `Reading List · ${todayKey}`,
      `# Read-Later Queue (${bookmarks.length})\n\n${
        lines.length ? lines.join('\n') : '_Your reading list is empty._'
      }`,
      '📚'
    );
  };

  const isSyncing = syncingFlash || syncingBookmarks;

  const getDueBadge = (card: FlashcardItem) => {
    const diff = diffDaysFromToday(card.dueDate, todayKey);
    if (diff <= 0) {
      return {
        label: 'Due now',
        cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60',
      };
    }
    if (card.intervalDays >= 7) {
      return {
        label: `Mastered · ${diff}d`,
        cls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/60',
      };
    }
    return {
      label: `In ${diff}d`,
      cls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200/70 dark:border-zinc-700/70',
    };
  };

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-[#f7f8fa] dark:bg-[#0f1117] overflow-hidden">
      {/* Header */}
      <header className="min-h-14 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 bg-white/90 dark:bg-[#13151d]/90 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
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
          <div className="h-8 w-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <GraduationCapIcon size={16} />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Read-Later &amp; Flashcards
            </h1>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {isSyncing ? 'Syncing to cloud…' : 'Cloud synced · SM-2 spaced repetition'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ToolGuideButton
            guideId={tab === 'flashcards' ? 'study-flashcards' : 'study-readlater'}
          />
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800 text-xs">
          <button
            type="button"
            onClick={() => setTab('flashcards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              tab === 'flashcards'
                ? 'bg-white dark:bg-[#1a1d27] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <GraduationCapIcon size={13} />
            <span>Flashcards (SM-2)</span>
            {dueCards.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                {dueCards.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('readlater')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              tab === 'readlater'
                ? 'bg-white dark:bg-[#1a1d27] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <BookOpenIcon size={13} />
            <span>Read-Later Queue</span>
            {readStats.unread > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                {readStats.unread}
              </span>
            )}
          </button>
        </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {tab === 'flashcards' ? (
          <div className="max-w-5xl mx-auto space-y-5">
            {/* KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Due Today
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {dueCards.length}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  Ready for active recall
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Total Cards
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {cards.length}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  Across {decks.length} deck{decks.length === 1 ? '' : 's'}
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Mastered (7d+)
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {masteredCount}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  Long-term memory
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                  <FlameIcon size={12} className="text-orange-500" />
                  Study Streak
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {flashState.streakDays}d
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5 tabular-nums">
                  {flashState.totalReviewed} total reviews
                </div>
              </div>
            </div>

            {sessionActive ? (
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 sm:p-8 space-y-5">
                {sessionDone || !activeCard ? (
                  <div className="py-6 text-center space-y-4">
                    <div className="h-14 w-14 mx-auto rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <CheckIcon size={28} />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                        Study Session Complete!
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        You reviewed {sessionQueue.length} card
                        {sessionQueue.length === 1 ? '' : 's'} · Streak:{' '}
                        {flashState.streakDays} day{flashState.streakDays === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 tabular-nums">
                        Again: {sessionCounts.again}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 tabular-nums">
                        Hard: {sessionCounts.hard}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 tabular-nums">
                        Good: {sessionCounts.good}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 tabular-nums">
                        Easy: {sessionCounts.easy}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={exitSession}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        Done
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          startSession(cardsInSelectedDeck.map((c) => c.id))
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                      >
                        <RotateCcwIcon size={13} />
                        Practice Deck Again
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                          {activeCard.deck}
                        </span>
                        <span className="text-xs text-zinc-500 tabular-nums">
                          Card {sessionIndex + 1} of {sessionQueue.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={exitSession}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <XIcon size={13} />
                        Exit
                      </button>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-300"
                        style={{
                          width: `${((sessionIndex + (showAnswer ? 1 : 0.4)) / sessionQueue.length) * 100}%`,
                        }}
                      />
                    </div>

                    {/* Flip Card */}
                    <button
                      type="button"
                      onClick={() => setShowAnswer((v) => !v)}
                      className="w-full min-h-[220px] rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-[#0f1117] hover:border-indigo-400 transition-colors p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-4"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                        {showAnswer ? 'Answer' : 'Question'}
                      </span>
                      <div className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-50 whitespace-pre-wrap leading-relaxed max-w-2xl">
                        {showAnswer ? activeCard.back : activeCard.front}
                      </div>
                      {showAnswer && (
                        <div className="text-xs text-zinc-400 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 w-full max-w-md">
                          Front: {activeCard.front}
                        </div>
                      )}
                      {!showAnswer && (
                        <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                          Click card or press Space to reveal answer
                        </span>
                      )}
                    </button>

                    {!showAnswer ? (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => setShowAnswer(true)}
                          className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm"
                        >
                          Show Answer <span className="opacity-70 text-xs ml-1">(Space)</span>
                        </button>
                      </div>
                    ) : (
                      ratingPreviews && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {(
                            [
                              {
                                rating: 'again',
                                label: 'Again',
                                key: '1',
                                cls: 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/60',
                              },
                              {
                                rating: 'hard',
                                label: 'Hard',
                                key: '2',
                                cls: 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/60',
                              },
                              {
                                rating: 'good',
                                label: 'Good',
                                key: '3',
                                cls: 'bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900/60',
                              },
                              {
                                rating: 'easy',
                                label: 'Easy',
                                key: '4',
                                cls: 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60',
                              },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.rating}
                              type="button"
                              onClick={() => handleRateCard(btn.rating)}
                              className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-0.5 transition-colors ${btn.cls}`}
                            >
                              <span>
                                {btn.label}{' '}
                                <span className="opacity-60 font-mono text-[10px]">
                                  [{btn.key}]
                                </span>
                              </span>
                              <span className="text-[11px] font-medium opacity-80 tabular-nums">
                                Next: {ratingPreviews[btn.rating]}
                              </span>
                            </button>
                          ))}
                        </div>
                      )
                    )}
                  </>
                )}
              </div>
            ) : (
              <>
                {/* Study Toolbar & Deck Filters */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['All', ...decks].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedDeck(d)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                          selectedDeck === d
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white dark:bg-[#161922] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-400'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExtractFromNotes}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161922] hover:border-indigo-400 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                    >
                      <SparklesIcon size={13} className="text-indigo-500" />
                      Auto-Extract from Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportDeckToNote()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161922] hover:border-indigo-400 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                    >
                      <SaveIcon size={13} />
                      Export Deck
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        startSession(
                          (dueInSelectedDeck.length > 0
                            ? dueInSelectedDeck
                            : cardsInSelectedDeck
                          ).map((c) => c.id)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                    >
                      <PlayIcon size={13} />
                      {dueInSelectedDeck.length > 0
                        ? `Start Study Session (${dueInSelectedDeck.length})`
                        : `Practice All (${cardsInSelectedDeck.length})`}
                    </button>
                  </div>
                </div>

                {/* Quick Add Card Form */}
                <form
                  onSubmit={handleAddCard}
                  className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
                >
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      list="study-deck-options"
                      value={newDeck}
                      onChange={(e) => setNewDeck(e.target.value)}
                      placeholder="Deck"
                      className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                    />
                    <datalist id="study-deck-options">
                      {decks.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>
                  <input
                    type="text"
                    value={newFront}
                    onChange={(e) => setNewFront(e.target.value)}
                    placeholder="Front (Question / Term)"
                    required
                    className="sm:col-span-4 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                  />
                  <input
                    type="text"
                    value={newBack}
                    onChange={(e) => setNewBack(e.target.value)}
                    placeholder="Back (Answer / Definition)"
                    required
                    className="sm:col-span-4 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                  >
                    <PlusIcon size={13} />
                    Add Card
                  </button>
                </form>

                {/* Card Library */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      Card Library ({filteredCards.length})
                    </span>
                    <div className="relative w-full sm:w-64">
                      <SearchIcon
                        size={13}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                      />
                      <input
                        type="text"
                        value={cardSearch}
                        onChange={(e) => setCardSearch(e.target.value)}
                        placeholder="Search cards..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] text-xs"
                      />
                    </div>
                  </div>

                  {filteredCards.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-xs text-zinc-500">
                      No flashcards match. Add a card above or click{' '}
                      <strong>Auto-Extract from Notes</strong>.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {filteredCards.map((card) => {
                        const badge = getDueBadge(card);
                        return (
                          <div
                            key={card.id}
                            className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 flex flex-col gap-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                                  {card.deck}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium border tabular-nums ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startSession([card.id])}
                                  title="Practice this card"
                                  className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                  <PlayIcon size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCard(card.id)}
                                  title="Delete card"
                                  className="p-1 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                  <TrashIcon size={12} />
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                {card.front}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                {card.back}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          /* Read-Later Bookmarks Tab */
          <div className="max-w-5xl mx-auto space-y-5">
            {/* KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Unread Queue
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {readStats.unread}
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Reading Now
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {readStats.reading}
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Finished
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {readStats.done}
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Saved Highlights
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {readStats.highlights}
                </div>
              </div>
            </div>

            {/* Quick Save Link Form */}
            <form
              onSubmit={handleAddBookmark}
              className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
            >
              <input
                type="text"
                value={bmUrl}
                onChange={(e) => setBmUrl(e.target.value)}
                placeholder="https://article-or-video.com"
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
                type="number"
                min={1}
                max={600}
                value={bmMinutes}
                onChange={(e) => setBmMinutes(e.target.value)}
                placeholder="Min"
                className="sm:col-span-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
              >
                <PlusIcon size={13} />
                Save Link
              </button>
              <input
                type="text"
                value={bmNotes}
                onChange={(e) => setBmNotes(e.target.value)}
                placeholder="Optional takeaway or why you saved this..."
                className="sm:col-span-12 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
              />
            </form>

            {/* Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unread', label: 'Unread' },
                    { id: 'reading', label: 'Reading' },
                    { id: 'done', label: 'Done' },
                    { id: 'favorites', label: 'Favorites' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setReadFilter(pill.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                      readFilter === pill.id
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white dark:bg-[#161922] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={readCatFilter}
                  onChange={(e) => setReadCatFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] text-xs"
                >
                  <option value="All">All Categories</option>
                  {BOOKMARK_CATS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <SearchIcon
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={readSearch}
                    onChange={(e) => setReadSearch(e.target.value)}
                    placeholder="Search links or quotes..."
                    className="w-48 pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleExportReadingList()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#161922] hover:border-indigo-400 text-xs font-medium"
                >
                  <SaveIcon size={13} />
                  Export List
                </button>
              </div>
            </div>

            {/* Reading Cards */}
            {filteredBookmarks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center space-y-2">
                <BookmarkIcon size={24} className="mx-auto text-zinc-400" />
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  No saved items in this view
                </div>
                <p className="text-[11px] text-zinc-500">
                  Save an article, video, or paper above — highlights sync directly with your Vault bookmarks.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredBookmarks.map((b) => {
                  const status: ReadStatus = b.status ?? 'unread';
                  const highlights = b.highlights ?? [];
                  const showHlInput = openHighlightId === b.id;

                  return (
                    <article
                      key={b.id}
                      className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={b.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1.5"
                            >
                              <span className="truncate">{b.title}</span>
                              <ExternalLinkIcon size={12} className="shrink-0 opacity-60" />
                            </a>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                            <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                              {getHostname(b.url)}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                              {b.category}
                            </span>
                            {b.readMinutes && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <ClockIcon size={11} />
                                {b.readMinutes} min
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <div className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800 text-[10px]">
                            {(['unread', 'reading', 'done'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => updateBookmarkStatus(b.id, st)}
                                className={`px-2 py-1 rounded-md font-medium capitalize transition-colors ${
                                  status === st
                                    ? st === 'done'
                                      ? 'bg-emerald-600 text-white'
                                      : st === 'reading'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-indigo-600 text-white'
                                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleBookmarkFavorite(b.id)}
                            title={b.isFavorite ? 'Remove favorite' : 'Favorite'}
                            className={`p-1.5 rounded-md ${
                              b.isFavorite
                                ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                                : 'text-zinc-400 hover:text-amber-500'
                            }`}
                          >
                            <StarIcon size={14} filled={Boolean(b.isFavorite)} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBookmarks((prev) => prev.filter((item) => item.id !== b.id))
                            }
                            title="Delete bookmark"
                            className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600"
                          >
                            <TrashIcon size={14} />
                          </button>
                        </div>
                      </div>

                      {b.notes && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {b.notes}
                        </p>
                      )}

                      {highlights.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            Highlights ({highlights.length})
                          </div>
                          {highlights.map((hl, idx) => (
                            <div
                              key={`${b.id}-hl-${idx}`}
                              className="flex items-start justify-between gap-2 pl-3 pr-2 py-1.5 border-l-2 border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/20 rounded-r-lg text-xs text-zinc-700 dark:text-zinc-200"
                            >
                              <span>&ldquo;{hl}&rdquo;</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteHighlight(b.id, idx)}
                                className="text-zinc-400 hover:text-rose-500 shrink-0"
                              >
                                <XIcon size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {showHlInput && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={highlightDrafts[b.id] ?? ''}
                            onChange={(e) =>
                              setHighlightDrafts((prev) => ({
                                ...prev,
                                [b.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddHighlight(b.id);
                              }
                            }}
                            placeholder="Paste a quote or highlight..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddHighlight(b.id)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                          >
                            Save
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenHighlightId((prev) => (prev === b.id ? null : b.id))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-medium"
                        >
                          <PlusIcon size={11} />
                          {showHlInput ? 'Hide Highlight Box' : 'Add Highlight'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMakeLiteratureNote(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-medium"
                        >
                          <FileTextIcon size={11} />
                          Create Literature Note
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMakeFlashcardFromBookmark(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-medium"
                        >
                          <GraduationCapIcon size={11} />
                          Make Flashcard
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <SmartFlashcardsModal
        open={extractModalOpen}
        notes={notes}
        existingCards={cards}
        onClose={() => setExtractModalOpen(false)}
        onAddCards={(newCards) => {
          setFlashState((prev) => ({
            ...prev,
            cards: [...newCards, ...prev.cards],
          }));
          toast.success(
            `Added ${newCards.length} flashcard${newCards.length === 1 ? '' : 's'} to study`
          );
        }}
      />
    </div>
  );
}
