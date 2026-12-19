import { useEffect, useMemo, useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import {
  TOOL_GUIDE_CATEGORIES,
  TOOL_GUIDE_MAP,
  TOOL_GUIDES,
  type ToolGuideCategory,
  type ToolGuideId,
} from '../../utils/toolGuides';
import {
  ArrowUpIcon,
  BookOpenIcon,
  ChevronLeftIcon,
  CompassIcon,
  HelpCircleIcon,
  LightbulbIcon,
  SearchIcon,
  XIcon,
} from './Icons';

interface ToolGuideButtonProps {
  guideId: ToolGuideId;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function ToolGuideButton({
  guideId,
  label = 'Guide',
  compact = false,
  className = '',
}: ToolGuideButtonProps) {
  const openToolGuide = useUIStore((s) => s.openToolGuide);
  const entry = TOOL_GUIDE_MAP[guideId];

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => openToolGuide(guideId)}
        title={`How to use ${entry?.title ?? 'this tool'} & examples`}
        aria-label={`How to use ${entry?.title ?? 'this tool'}`}
        className={`inline-flex items-center justify-center p-1.5 rounded-lg text-zinc-500 hover:text-indigo-600 dark:text-zinc-400 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors shrink-0 ${className}`}
      >
        <HelpCircleIcon size={15} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => openToolGuide(guideId)}
      title={`How to use ${entry?.title ?? 'this tool'} & examples`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/35 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${className}`}
    >
      <HelpCircleIcon size={13} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

interface ToolGuideModalProps {
  onStartTour?: () => void;
}

function ToolGuideDialog({
  activeId,
  onStartTour,
}: {
  activeId: ToolGuideId | 'catalog';
  onStartTour?: () => void;
}) {
  const openToolGuide = useUIStore((s) => s.openToolGuide);
  const closeToolGuide = useUIStore((s) => s.closeToolGuide);
  const setView = useUIStore((s) => s.setView);
  const activeView = useUIStore((s) => s.activeView);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<ToolGuideCategory | 'All'>('All');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeToolGuide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeToolGuide]);

  const filteredGuides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TOOL_GUIDES.filter((g) => {
      if (catFilter !== 'All' && g.category !== catFilter) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.subTools.some(
          (st) =>
            st.name.toLowerCase().includes(q) || st.desc.toLowerCase().includes(q)
        )
      );
    });
  }, [search, catFilter]);

  const selectedGuide =
    activeId === 'catalog' ? null : TOOL_GUIDE_MAP[activeId] ?? null;

  const groupedCatalog = useMemo(() => {
    const map = new Map<ToolGuideCategory, typeof filteredGuides>();
    for (const cat of TOOL_GUIDE_CATEGORIES) {
      const items = filteredGuides.filter((g) => g.category === cat);
      if (items.length > 0) map.set(cat, items);
    }
    return Array.from(map.entries());
  }, [filteredGuides]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-zinc-950/60 backdrop-blur-xs"
      onClick={closeToolGuide}
      role="dialog"
      aria-modal="true"
      aria-label="Daily Notes OS Tools Guide & Examples"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90vh] h-[680px] overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl flex flex-col"
      >
        {/* Top Modal Header */}
        <header className="px-5 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3 bg-white dark:bg-[#161922] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <BookOpenIcon size={16} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {selectedGuide
                  ? `${selectedGuide.emoji} ${selectedGuide.title} — Guide`
                  : `All-Tools Guide & Examples (${TOOL_GUIDES.length})`}
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Plain-English instructions, worked examples &amp; sub-tool explanations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedGuide && (
              <button
                type="button"
                onClick={() => openToolGuide('catalog')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <ChevronLeftIcon size={13} />
                <span className="hidden sm:inline">All Tools ({TOOL_GUIDES.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={closeToolGuide}
              aria-label="Close guide"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <XIcon size={16} />
            </button>
          </div>
        </header>

        {/* Body: Left Directory Rail + Right Guide Panel */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Desktop Directory Sidebar */}
          <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#11131b] overflow-hidden">
            <div className="p-3 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
              <div className="relative">
                <SearchIcon
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find any tool or sub-tool..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
              <button
                type="button"
                onClick={() => openToolGuide('catalog')}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors ${
                  activeId === 'catalog'
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                }`}
              >
                <span>All Tools Overview</span>
                <span className="text-[10px] opacity-80 tabular-nums">
                  {TOOL_GUIDES.length}
                </span>
              </button>

              {groupedCatalog.map(([cat, items]) => (
                <div key={cat} className="space-y-0.5">
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                    {cat}
                  </div>
                  {items.map((item) => {
                    const isActive = activeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openToolGuide(item.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition-colors ${
                          isActive
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                            : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/70'
                        }`}
                      >
                        <span className="shrink-0">{item.emoji}</span>
                        <span className="truncate">{item.title}</span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {groupedCatalog.length === 0 && (
                <div className="px-3 py-6 text-center text-xs text-zinc-400">
                  No matching tools
                </div>
              )}
            </div>
          </aside>

          {/* Main Content Scroll Area */}
          <main className="flex-1 min-w-0 min-h-0 overflow-y-auto p-5 sm:p-6">
            {!selectedGuide ? (
              <div className="space-y-5">
                {/* Mobile search + Category Filter pills */}
                <div className="space-y-2.5">
                  <div className="relative md:hidden">
                    <SearchIcon
                      size={13}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search all 31 tools & sub-tools..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['All', ...TOOL_GUIDE_CATEGORIES] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCatFilter(cat)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                          catFilter === cat
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white dark:bg-[#0f1117] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {groupedCatalog.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-xs text-zinc-500">
                    No tools matched &ldquo;{search}&rdquo;. Try another keyword.
                  </div>
                ) : (
                  groupedCatalog.map(([cat, items]) => (
                    <section key={cat} className="space-y-2.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        {cat}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => openToolGuide(item.id)}
                            className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#0f1117] hover:border-indigo-400 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 text-left transition-all flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                <span>{item.emoji}</span>
                                <span>{item.title}</span>
                              </span>
                              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium shrink-0">
                                View →
                              </span>
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                              {item.tagline}
                            </p>
                            <div className="text-[10px] text-zinc-400">
                              {item.subTools.length} sub-feature
                              {item.subTools.length === 1 ? '' : 's'} explained
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-5 max-w-3xl">
                {/* Guide Hero */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-200/80 dark:border-zinc-800">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                      {selectedGuide.category}
                    </span>
                    <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                      <span>{selectedGuide.emoji}</span>
                      <span>{selectedGuide.title}</span>
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {selectedGuide.tagline}
                    </p>
                  </div>

                  {selectedGuide.navView && selectedGuide.navView !== activeView && (
                    <button
                      type="button"
                      onClick={() => {
                        setView(selectedGuide.navView!);
                        closeToolGuide();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                    >
                      <span>Open This Tool</span>
                      <ArrowUpIcon size={13} className="rotate-45" />
                    </button>
                  )}
                </div>

                {/* When To Use */}
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/80 dark:border-zinc-800 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    When to use this
                  </div>
                  <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    {selectedGuide.whenToUse}
                  </p>
                </div>

                {/* Step-by-Step */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Step-by-step how to use
                  </h4>
                  <ol className="space-y-2">
                    {selectedGuide.howToSteps.map((stepText, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 p-3 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-white dark:bg-[#131620] text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed"
                      >
                        <span className="h-5 w-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {idx + 1}
                        </span>
                        <span>{stepText}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Worked Example */}
                <div className="rounded-2xl border border-indigo-200/90 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Real-World Example
                    </span>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedGuide.example.title}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">
                    <strong>Situation:</strong> {selectedGuide.example.scenario}
                  </p>
                  <pre className="p-3 rounded-xl bg-white dark:bg-[#0f1117] border border-indigo-200/70 dark:border-indigo-800/50 text-xs font-mono text-indigo-900 dark:text-indigo-200 whitespace-pre-wrap break-words leading-relaxed">
                    {selectedGuide.example.sample}
                  </pre>
                  <p className="text-xs text-zinc-700 dark:text-zinc-200">
                    <strong>Result:</strong> {selectedGuide.example.outcome}
                  </p>
                </div>

                {/* Sub-tools & varieties explained */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Every sub-tool, mode &amp; option inside
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedGuide.subTools.map((sub) => (
                      <div
                        key={sub.name}
                        className="p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#0f1117] space-y-0.5"
                      >
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {sub.name}
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {sub.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pro Tip */}
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <LightbulbIcon size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    <strong>Pro Tip:</strong> {selectedGuide.proTip}
                  </span>
                </div>
              </div>
            )}
          </main>
        </div>

        {/* Footer */}
        <footer className="px-5 py-3 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Click the <strong>? Guide</strong> button in any screen anytime for instant help &amp; examples.
          </div>
          <div className="flex items-center gap-2">
            {onStartTour && (
              <button
                type="button"
                onClick={() => {
                  closeToolGuide();
                  onStartTour();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-[#1a1d27] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-medium"
              >
                <CompassIcon size={13} />
                Launch 10-Step Tour
              </button>
            )}
            <button
              type="button"
              onClick={closeToolGuide}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              Got It
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export function ToolGuideModal({ onStartTour }: ToolGuideModalProps) {
  const activeToolGuideId = useUIStore((s) => s.activeToolGuideId);
  if (!activeToolGuideId) return null;
  return <ToolGuideDialog activeId={activeToolGuideId} onStartTour={onStartTour} />;
}
