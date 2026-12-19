import { useCallback, useEffect, useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import type { NavView } from '../../types';
import {
  ArrowDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloudIcon,
  CompassIcon,
  FileTextIcon,
  GraduationCapIcon,
  HomeIcon,
  KanbanIcon,
  LockIcon,
  NetworkIcon,
  PaletteIcon,
  SparklesIcon,
  WalletIcon,
  XIcon,
} from '../ui/Icons';

interface TourStep {
  id: string;
  view: NavView;
  targetSelector?: string;
  badge: string;
  title: string;
  description: string;
  highlights: string[];
  icon: React.ReactNode;
  accentBg: string;
  ctaLabel?: string;
  ctaAction?: 'templates' | 'appearance' | 'palette';
  shortcuts?: Array<{ key: string; label: string }>;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    view: 'hub',
    badge: 'Welcome Tour',
    title: 'Welcome to Daily Notes OS',
    description:
      'Your all-in-one cloud & offline Daily Work OS — notes, HTML library, cloud files, knowledge graph, flashcards, Kanban, finances, and everyday utilities in one fast workspace.',
    highlights: [
      'Cloud synced across devices',
      'Works offline (Installable PWA)',
      'Zero-knowledge encryption option',
      'Take a 60-second walkthrough',
    ],
    icon: <SparklesIcon size={20} />,
    accentBg: 'bg-indigo-600 text-white',
  },
  {
    id: 'hub',
    view: 'hub',
    targetSelector: '[data-tour="nav-hub"]',
    badge: 'Home Base',
    title: 'Command Hub & Voice Scratchpad',
    description:
      'Start every day here with your live clock, top tasks, daily habit check-ins, ambient focus soundscapes, and a multi-language Voice Quick Capture scratchpad.',
    highlights: [
      '16-language voice dictation',
      'Daily priorities & habits',
      'Ambient focus soundscapes',
      'Instant recent notes & HTML',
    ],
    icon: <HomeIcon size={20} />,
    accentBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'editor',
    view: 'all',
    targetSelector: '[data-tour="new-note"]',
    badge: 'Writing Engine',
    title: 'Visual Editor, 12 Templates & PDF Export',
    description:
      'Write effortlessly with a Notion-style Visual Block editor, raw Markdown, or live Preview. Use / slash commands, voice dictation, 12 starter templates, and 1-click clean vector PDF export.',
    highlights: [
      'Visual / Markdown / Preview',
      '/ slash commands & callouts',
      '12 categorized templates',
      'Clean A4 vector PDF export',
    ],
    icon: <FileTextIcon size={20} />,
    accentBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    ctaLabel: 'Browse 12 Templates',
    ctaAction: 'templates',
  },
  {
    id: 'privacy-share',
    view: 'all',
    targetSelector: '[data-tour="nav-all"]',
    badge: 'Privacy & Sharing',
    title: 'Zero-Knowledge Lock & 1-Click Share Links',
    description:
      'Lock private journals or secrets with client-side AES-256-GCM encryption (only your passphrase unlocks them), or share any note publicly with optional password protection and expiry.',
    highlights: [
      'Client-side AES-256-GCM lock',
      'Auto-relocks on note switch',
      'Public share links (1/7/30d)',
      'Optional link password',
    ],
    icon: <LockIcon size={20} />,
    accentBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  },
  {
    id: 'html-files',
    view: 'html',
    targetSelector: '[data-tour="nav-files"]',
    badge: 'Cloud Storage',
    title: '10 MB HTML Library & Cloud Files Vault',
    description:
      'Save complete interactive web pages, reports, and dashboards up to 10 MB inside the dedicated HTML Files tab, and store PDFs, images, and documents in your Cloud Files Vault.',
    highlights: [
      'Interactive sandboxed HTML viewer',
      'Up to 10 MB per document',
      'PDF & media Cloud Vault',
      'Fast Cloudflare R2 storage',
    ],
    icon: <CloudIcon size={20} />,
    accentBg: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'graph-split',
    view: 'graph',
    targetSelector: '[data-tour="nav-graph"]',
    badge: 'Connected Thinking',
    title: 'Knowledge Graph & Split-Screen Reference',
    description:
      'Connect notes with [[Note Title]] wiki-links and tags to visualize your entire brain as an interactive graph. Open any note or HTML report side-by-side in Split-Screen Reference Mode.',
    highlights: [
      'Force-directed [[wiki-link]] map',
      'Drag, zoom & filter by notebook',
      'Tag hubs & backlink inspector',
      '50/50 Split-Screen Reference',
    ],
    icon: <NetworkIcon size={20} />,
    accentBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
  },
  {
    id: 'study',
    view: 'study',
    targetSelector: '[data-tour="nav-study"]',
    badge: 'Learning System',
    title: 'Read-Later Queue & SM-2 Flashcards',
    description:
      'Track saved articles with Reading Status and highlights, convert them to notes or cards, and master topics using SM-2 spaced repetition with Space / 1-4 keyboard review shortcuts.',
    highlights: [
      'Auto-extract Q:/A: & :: cards',
      'SM-2 spaced repetition engine',
      'Article status & highlights',
      '1-click literature notes',
    ],
    icon: <GraduationCapIcon size={20} />,
    accentBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'board-canvas',
    view: 'board',
    targetSelector: '[data-tour="nav-board"]',
    badge: 'Execution',
    title: 'Task Board, Habits & Canvas Studio',
    description:
      'Move tasks across a Kanban board, build consistency with daily habit streaks and time blocks, and sketch diagrams, wireframes, or mindmaps in Canvas Studio.',
    highlights: [
      '4-column Kanban board',
      'Daily habit streak tracker',
      'Time-blocking schedule',
      'Freehand Canvas whiteboard',
    ],
    icon: <KanbanIcon size={20} />,
    accentBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'finance-toolkit',
    view: 'finance',
    targetSelector: '[data-tour="nav-finance"]',
    badge: 'Everyday OS',
    title: 'Money & Bills, Vault & Work Toolkit',
    description:
      'Track expenses, income, category budgets, and upcoming subscription alerts. Save reusable {{variable}} prompts/snippets in Vault, plus Calendar, Insights, and 8 handy Work Toolkit utilities.',
    highlights: [
      'Expense & income charts + CSV',
      'Subscription renewal alerts',
      'Reusable {{variable}} snippets',
      'Calendar, Insights & 8 tools',
    ],
    icon: <WalletIcon size={20} />,
    accentBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'studio-shortcuts',
    view: 'hub',
    targetSelector: '[data-tour="appearance"]',
    badge: 'Personalize & Fly',
    title: 'Theme Studio, Shortcuts & Replay Anytime',
    description:
      'Make Daily Notes feel yours with 6 accent colors, 5 paper surfaces, and custom fonts/spacing. Press ⌘K anytime to jump anywhere — and replay this tour anytime from Settings or the sidebar.',
    highlights: [
      '6 accents · 5 paper surfaces',
      'Custom font, size & line height',
      'Replay tour from Footer/Settings',
    ],
    icon: <PaletteIcon size={20} />,
    accentBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
    ctaLabel: 'Open Theme Studio',
    ctaAction: 'appearance',
    shortcuts: [
      { key: '⌘K', label: 'Search / Jump' },
      { key: '⌘\\', label: 'Toggle Sidebar' },
      { key: '⌘⇧F', label: 'Focus Mode' },
      { key: '⌘S', label: 'Save Note' },
      { key: '/', label: 'Slash Menu' },
      { key: '[[]]', label: 'Wiki-Link' },
    ],
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface GuidedTourOverlayProps {
  open: boolean;
  onClose: () => void;
  onOpenTemplates: () => void;
  onOpenAppearance: () => void;
  onOpenCommandPalette: () => void;
}

function GuidedTourDialog({
  onClose,
  onOpenTemplates,
  onOpenAppearance,
  onOpenCommandPalette,
}: Omit<GuidedTourOverlayProps, 'open'>) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const step = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const progressPct = Math.round(((stepIndex + 1) / TOUR_STEPS.length) * 100);

  const measureTarget = useCallback(() => {
    const selector = TOUR_STEPS[stepIndex]?.targetSelector;
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    if (!selector || window.innerWidth < 768) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector<HTMLElement>(selector);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: Math.max(4, rect.top - 4),
      left: Math.max(4, rect.left - 4),
      width: rect.width + 8,
      height: rect.height + 8,
    });
  }, [stepIndex]);

  // Switch active view for live context preview & measure spotlight target
  useEffect(() => {
    const currentStep = TOUR_STEPS[stepIndex];
    useUIStore.getState().setView(currentStep.view);

    const selector = currentStep.targetSelector;
    if (selector && window.innerWidth >= 768) {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) {
        el.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      }
    }

    const raf1 = window.requestAnimationFrame(() => {
      measureTarget();
    });
    const timer = window.setTimeout(measureTarget, 140);

    const onResizeOrScroll = () => {
      window.requestAnimationFrame(measureTarget);
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [stepIndex, measureTarget]);

  const handleNext = useCallback(() => {
    if (stepIndex + 1 >= TOUR_STEPS.length) {
      onClose();
    } else {
      setStepIndex((i) => i + 1);
    }
  }, [stepIndex, onClose]);

  const handleBack = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  // Keyboard navigation: Right / Left / Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, handleNext, handleBack]);

  const handleCta = () => {
    const action = step.ctaAction;
    onClose();
    if (action === 'templates') onOpenTemplates();
    else if (action === 'appearance') onOpenAppearance();
    else if (action === 'palette') onOpenCommandPalette();
  };

  // Compute card placement on desktop next to spotlight, or centered modal
  const useAnchoredCard = Boolean(targetRect && viewport.w >= 768);
  const cardWidth = Math.min(430, viewport.w - 32);
  const estimatedCardHeight = step.shortcuts ? 460 : 390;

  let anchoredStyle: React.CSSProperties | undefined;
  if (useAnchoredCard && targetRect) {
    const spaceRight = viewport.w - (targetRect.left + targetRect.width);
    const left =
      spaceRight >= cardWidth + 28
        ? targetRect.left + targetRect.width + 18
        : Math.max(16, (viewport.w - cardWidth) / 2);
    const maxTop = Math.max(16, viewport.h - estimatedCardHeight - 16);
    const top = Math.min(maxTop, Math.max(16, targetRect.top - 12));
    anchoredStyle = {
      position: 'fixed',
      left,
      top,
      width: cardWidth,
      maxHeight: viewport.h - 32,
    };
  }

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Notes OS Feature Tour"
    >
      {/* Dimmed backdrop or cutout spotlight */}
      {targetRect ? (
        <div
          className="fixed rounded-xl border-2 border-indigo-500 pointer-events-none transition-all duration-200"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow:
              '0 0 0 9999px rgba(9, 9, 11, 0.56), 0 0 0 6px rgba(99, 102, 241, 0.25)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-zinc-950/60 backdrop-blur-[2px] pointer-events-none" />
      )}

      {/* Click-outside shield (keeps interaction focused inside tour card) */}
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      {/* Tour Card */}
      <div
        className={
          useAnchoredCard
            ? 'fixed z-[75] overflow-y-auto'
            : 'fixed inset-0 z-[75] flex items-center justify-center p-4 pointer-events-none'
        }
        style={useAnchoredCard ? anchoredStyle : undefined}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[440px] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Progress Bar */}
          <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="p-5 space-y-4">
            {/* Top Row: Step Badge + Skip */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                  <CompassIcon size={11} />
                  {step.badge}
                </span>
                <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
                  {stepIndex + 1} / {TOUR_STEPS.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <span>Skip Tour</span>
                <XIcon size={13} />
              </button>
            </div>

            {/* Icon + Title + Description */}
            <div className="flex items-start gap-3">
              <div
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${step.accentBg}`}
              >
                {step.icon}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                  {step.title}
                </h2>
                <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>

            {/* Feature Highlight Pills */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {step.highlights.map((item) => (
                <div
                  key={item}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mt-0.5" />
                  <span className="leading-snug">{item}</span>
                </div>
              ))}
            </div>

            {/* Keyboard Shortcut Cheat Sheet on final step */}
            {step.shortcuts && (
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                  Power Shortcuts
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  {step.shortcuts.map((sc) => (
                    <div
                      key={sc.key}
                      className="flex items-center justify-between gap-2 text-zinc-600 dark:text-zinc-300"
                    >
                      <span className="truncate">{sc.label}</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1a1d27] border border-zinc-200 dark:border-zinc-700 font-mono text-[10px] font-semibold text-zinc-700 dark:text-zinc-200 shrink-0">
                        {sc.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Contextual Action */}
            {step.ctaLabel && (
              <button
                type="button"
                onClick={handleCta}
                className="w-full py-1.5 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <SparklesIcon size={12} />
                {step.ctaLabel}
              </button>
            )}

            {/* Chapter Jump Dots */}
            <div className="flex items-center justify-center gap-1.5 pt-0.5">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  title={`${idx + 1}. ${s.title}`}
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIndex
                      ? 'w-5 bg-indigo-600'
                      : idx < stepIndex
                        ? 'w-1.5 bg-indigo-400/60 hover:bg-indigo-500'
                        : 'w-1.5 bg-zinc-200 dark:bg-zinc-700 hover:bg-zinc-400'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Footer Controls */}
          <div className="px-5 py-3 bg-zinc-50/70 dark:bg-[#13151d] border-t border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBack}
              disabled={isFirst}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeftIcon size={14} />
              Back
            </button>

            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-zinc-400">
              <ArrowDownIcon size={10} className="-rotate-90" />
              Arrow keys work
            </span>

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              {isLast ? 'Start Using Daily Notes' : 'Next'}
              {!isLast && <ChevronRightIcon size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GuidedTourOverlay({
  open,
  onClose,
  onOpenTemplates,
  onOpenAppearance,
  onOpenCommandPalette,
}: GuidedTourOverlayProps) {
  if (!open) return null;
  return (
    <GuidedTourDialog
      onClose={onClose}
      onOpenTemplates={onOpenTemplates}
      onOpenAppearance={onOpenAppearance}
      onOpenCommandPalette={onOpenCommandPalette}
    />
  );
}
