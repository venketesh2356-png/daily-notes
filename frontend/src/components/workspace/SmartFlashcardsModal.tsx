import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import type { Note } from '../../types';
import { getTodayDateKey, type FlashcardItem } from '../../types/workspace';
import {
  candidatesToFlashcards,
  extractSmartFlashcardCandidates,
  type FlashcardCandidate,
  type FlashcardSourcePattern,
} from '../../utils/studyEngine';
import {
  CheckIcon,
  GraduationCapIcon,
  SparklesIcon,
  XIcon,
} from '../ui/Icons';

export interface SmartFlashcardsModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  notes: Note[];
  existingCards: FlashcardItem[];
  singleNoteMode?: boolean;
  defaultDeck?: string;
  onClose: () => void;
  onAddCards: (cards: FlashcardItem[]) => void;
  onOpenStudyHub?: () => void;
}

type PatternFilter = 'all' | 'toggle' | 'bold-bullet' | 'heading' | 'qa-group';

const PATTERN_META: Record<
  FlashcardSourcePattern,
  { label: string; badgeClass: string }
> = {
  qa: {
    label: 'Q&A',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/60',
  },
  colon: {
    label: 'Term ::',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-800/60',
  },
  toggle: {
    label: 'Toggle',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-800/60',
  },
  'bold-bullet': {
    label: 'Bold Term',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/60',
  },
  heading: {
    label: 'Heading',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60',
  },
};

function matchesFilter(c: FlashcardCandidate, filter: PatternFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'qa-group') return c.pattern === 'qa' || c.pattern === 'colon';
  return c.pattern === filter;
}

function SmartFlashcardsDialog({
  title,
  subtitle,
  notes,
  existingCards,
  singleNoteMode = false,
  defaultDeck = '',
  onClose,
  onAddCards,
  onOpenStudyHub,
}: Omit<SmartFlashcardsModalProps, 'open'>) {
  const todayKey = useMemo(() => getTodayDateKey(), []);

  const candidates = useMemo(
    () => extractSmartFlashcardCandidates(notes, existingCards),
    [notes, existingCards]
  );

  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(candidates.filter((c) => !c.alreadyExists).map((c) => c.id))
  );
  const [edits, setEdits] = useState<
    Record<string, { front?: string; back?: string }>
  >({});
  const [patternFilter, setPatternFilter] = useState<PatternFilter>('all');
  const [showExisting, setShowExisting] = useState(false);
  const [deckOverride, setDeckOverride] = useState(
    singleNoteMode ? defaultDeck : ''
  );
  const [addedCount, setAddedCount] = useState<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const counts = useMemo(() => {
    let newTotal = 0;
    let existingTotal = 0;
    let toggle = 0;
    let boldBullet = 0;
    let heading = 0;
    let qaGroup = 0;

    for (const c of candidates) {
      if (c.alreadyExists) existingTotal += 1;
      else newTotal += 1;
      if (!showExisting && c.alreadyExists) continue;
      if (c.pattern === 'toggle') toggle += 1;
      else if (c.pattern === 'bold-bullet') boldBullet += 1;
      else if (c.pattern === 'heading') heading += 1;
      else qaGroup += 1;
    }

    return {
      newTotal,
      existingTotal,
      all: toggle + boldBullet + heading + qaGroup,
      toggle,
      boldBullet,
      heading,
      qaGroup,
    };
  }, [candidates, showExisting]);

  const visibleCandidates = useMemo(
    () =>
      candidates.filter((c) => {
        if (!showExisting && c.alreadyExists) return false;
        return matchesFilter(c, patternFilter);
      }),
    [candidates, showExisting, patternFilter]
  );

  const selectedList = useMemo(
    () =>
      candidates
        .filter((c) => selectedIds.has(c.id))
        .map((c) => ({
          ...c,
          front: (edits[c.id]?.front ?? c.front).trim(),
          back: (edits[c.id]?.back ?? c.back).trim(),
        }))
        .filter((c) => c.front.length >= 2 && c.back.length >= 2),
    [candidates, selectedIds, edits]
  );

  const allVisibleSelected =
    visibleCandidates.length > 0 &&
    visibleCandidates.every((c) => selectedIds.has(c.id));

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const c of visibleCandidates) next.delete(c.id);
      } else {
        for (const c of visibleCandidates) next.add(c.id);
      }
      return next;
    });
  };

  const handleSave = () => {
    if (selectedList.length === 0) {
      toast('Select at least one flashcard to add.');
      return;
    }
    const created = candidatesToFlashcards(
      selectedList,
      todayKey,
      deckOverride.trim() || undefined
    );
    onAddCards(created);
    setAddedCount(created.length);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5 bg-zinc-950/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Smart Auto-Flashcards"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <header className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <GraduationCapIcon size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {title ||
                  (singleNoteMode
                    ? 'Turn This Note into Flashcards'
                    : 'Smart Auto-Extract Flashcards')}
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                {subtitle ||
                  'Auto-detects Toggles, Bold Terms, Headings, Q&A, and Term :: Definition — edit before adding.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <XIcon size={16} />
          </button>
        </header>

        {addedCount !== null ? (
          <div className="p-8 text-center space-y-4">
            <div className="h-14 w-14 mx-auto rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckIcon size={28} />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Added {addedCount} Flashcard{addedCount === 1 ? '' : 's'} to SM-2 Study!
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Scheduled for review today so you can start building long-term memory right away.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              {onOpenStudyHub && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStudyHub();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  <GraduationCapIcon size={14} />
                  Open Read &amp; Study →
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Filter & Deck Controls */}
            <div className="px-5 py-3 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#11131b] space-y-2.5 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${counts.all})` },
                      { id: 'toggle', label: `Toggles (${counts.toggle})` },
                      { id: 'bold-bullet', label: `Bold Terms (${counts.boldBullet})` },
                      { id: 'heading', label: `Headings (${counts.heading})` },
                      { id: 'qa-group', label: `Q&A / :: (${counts.qaGroup})` },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setPatternFilter(chip.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        patternFilter === chip.id
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white dark:bg-[#0f1117] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-400'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {counts.existingTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowExisting((v) => !v)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                      showExisting
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                        : 'bg-white dark:bg-[#0f1117] border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {showExisting ? 'Hide' : 'Show'} already added ({counts.existingTotal})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <label
                    htmlFor="smart-fc-deck"
                    className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0"
                  >
                    Target Deck:
                  </label>
                  <input
                    id="smart-fc-deck"
                    type="text"
                    value={deckOverride}
                    onChange={(e) => setDeckOverride(e.target.value)}
                    placeholder={
                      singleNoteMode
                        ? defaultDeck || 'Notes'
                        : 'Auto (each note’s notebook)'
                    }
                    className="flex-1 max-w-xs px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {visibleCandidates.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAllVisible}
                    className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {allVisibleSelected ? 'Deselect visible' : 'Select all visible'}
                  </button>
                )}
              </div>
            </div>

            {/* Candidate List */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-2.5">
              {visibleCandidates.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#0f1117] p-6 space-y-3 text-center">
                  <SparklesIcon
                    size={22}
                    className="mx-auto text-indigo-500 opacity-80"
                  />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                      {counts.existingTotal > 0 && !showExisting
                        ? 'All detected flashcards are already in your deck!'
                        : 'No flashcard patterns found yet'}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                      {counts.existingTotal > 0 && !showExisting
                        ? `You already imported ${counts.existingTotal} card${counts.existingTotal === 1 ? '' : 's'} from these notes. Click "Show already added" above to view or re-add them.`
                        : 'Write normally using any of these 4 formats and they will be picked up automatically:'}
                    </p>
                  </div>

                  {!(counts.existingTotal > 0 && !showExisting) && (
                    <div className="grid sm:grid-cols-2 gap-2 text-left max-w-xl mx-auto pt-1 text-[11px]">
                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#161922] border border-zinc-200/80 dark:border-zinc-800">
                        <div className="font-semibold text-emerald-700 dark:text-emerald-300 mb-0.5">
                          Bold Term Bullet
                        </div>
                        <code className="text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                          - **ROCE**: EBIT / Capital Employed
                        </code>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#161922] border border-zinc-200/80 dark:border-zinc-800">
                        <div className="font-semibold text-violet-700 dark:text-violet-300 mb-0.5">
                          Collapsible Toggle
                        </div>
                        <code className="text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                          :::toggle Question? / Answer :::
                        </code>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#161922] border border-zinc-200/80 dark:border-zinc-800">
                        <div className="font-semibold text-amber-700 dark:text-amber-300 mb-0.5">
                          Heading + Paragraph
                        </div>
                        <code className="text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                          ## Compounding / Returns on returns…
                        </code>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#161922] border border-zinc-200/80 dark:border-zinc-800">
                        <div className="font-semibold text-indigo-700 dark:text-indigo-300 mb-0.5">
                          Q&amp;A or ::
                        </div>
                        <code className="text-[10px] font-mono text-zinc-600 dark:text-zinc-300">
                          Q: … / A: … or Term :: Definition
                        </code>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                visibleCandidates.map((cand) => {
                  const checked = selectedIds.has(cand.id);
                  const meta = PATTERN_META[cand.pattern];
                  const frontVal = edits[cand.id]?.front ?? cand.front;
                  const backVal = edits[cand.id]?.back ?? cand.back;

                  return (
                    <div
                      key={cand.id}
                      className={`rounded-xl border p-3 transition-colors space-y-2 ${
                        checked
                          ? 'border-indigo-300 dark:border-indigo-800/80 bg-indigo-50/35 dark:bg-indigo-950/20'
                          : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#13151d]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] font-medium text-zinc-700 dark:text-zinc-200 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(cand.id)}
                            className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-600 text-indigo-600 accent-indigo-600"
                          />
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          {!singleNoteMode && (
                            <span className="text-[11px] text-zinc-400 truncate max-w-[260px]">
                              from {cand.sourceNoteTitle}
                            </span>
                          )}
                        </label>

                        <div className="flex items-center gap-1.5 text-[10px]">
                          {cand.alreadyExists && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60 font-medium">
                              Already in deck
                            </span>
                          )}
                          <span className="text-zinc-400">
                            Deck: {deckOverride.trim() || cand.deck}
                          </span>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-2 pl-6">
                        <input
                          type="text"
                          value={frontVal}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [cand.id]: {
                                ...prev[cand.id],
                                front: e.target.value,
                              },
                            }))
                          }
                          aria-label="Flashcard front"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#0f1117] text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                        />
                        <textarea
                          rows={2}
                          value={backVal}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [cand.id]: {
                                ...prev[cand.id],
                                back: e.target.value,
                              },
                            }))
                          }
                          aria-label="Flashcard back"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#0f1117] text-xs text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 resize-y"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <footer className="px-5 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                <strong className="text-zinc-800 dark:text-zinc-100 tabular-nums">
                  {selectedList.length}
                </strong>{' '}
                card{selectedList.length === 1 ? '' : 's'} selected
                {singleNoteMode
                  ? ''
                  : ` · ${counts.newTotal} new across ${notes.length} notes`}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={selectedList.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <GraduationCapIcon size={13} />
                  <span>
                    Add {selectedList.length}{' '}
                    {selectedList.length === 1 ? 'Card' : 'Cards'} to Study
                  </span>
                </button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

export default function SmartFlashcardsModal(props: SmartFlashcardsModalProps) {
  if (!props.open) return null;
  return <SmartFlashcardsDialog {...props} />;
}
