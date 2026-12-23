import { useEscape } from '../../hooks/useEscape';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import type {
  AccentColor,
  EditorFont,
  EditorFontSize,
  EditorLineHeight,
  SurfaceTheme,
} from '../../types';
import {
  CheckIcon,
  MoonIcon,
  PaletteIcon,
  RotateCcwIcon,
  SunIcon,
  XIcon,
} from '../ui/Icons';

interface AppearanceStudioModalProps {
  open: boolean;
  onClose: () => void;
}

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; swatch: string }> = [
  { id: 'indigo', label: 'Indigo', swatch: '#4f46e5' },
  { id: 'violet', label: 'Violet', swatch: '#7c3aed' },
  { id: 'sky', label: 'Ocean Sky', swatch: '#0284c7' },
  { id: 'emerald', label: 'Emerald', swatch: '#059669' },
  { id: 'amber', label: 'Amber', swatch: '#d97706' },
  { id: 'rose', label: 'Rose', swatch: '#e11d48' },
];

const SURFACE_OPTIONS: Array<{
  id: SurfaceTheme;
  label: string;
  desc: string;
  lightSwatch: string;
  darkSwatch: string;
}> = [
  {
    id: 'default',
    label: 'Default',
    desc: 'Crisp pure white / slate',
    lightSwatch: '#ffffff',
    darkSwatch: '#0f1117',
  },
  {
    id: 'sepia',
    label: 'Warm Sepia',
    desc: 'Gentle paper tint',
    lightSwatch: '#fbf6ec',
    darkSwatch: '#191512',
  },
  {
    id: 'midnight',
    label: 'Midnight Navy',
    desc: 'Deep calm blue',
    lightSwatch: '#f4f7fb',
    darkSwatch: '#0b1120',
  },
  {
    id: 'forest',
    label: 'Forest Sage',
    desc: 'Natural focus green',
    lightSwatch: '#f4f8f4',
    darkSwatch: '#0e1612',
  },
  {
    id: 'nord',
    label: 'Nord Frost',
    desc: 'Cool Scandinavian slate',
    lightSwatch: '#f5f7fa',
    darkSwatch: '#242933',
  },
];

export default function AppearanceStudioModal({
  open,
  onClose,
}: AppearanceStudioModalProps) {
  const {
    theme,
    setTheme,
    accentColor,
    setAccentColor,
    surfaceTheme,
    setSurfaceTheme,
    editorFont,
    setEditorFont,
    editorFontSize,
    setEditorFontSize,
    editorLineHeight,
    setEditorLineHeight,
    editorWidth,
    setEditorWidth,
    resetAppearance,
  } = useUIStore();

  useEscape(onClose, open);

  if (!open) return null;

  const fontClass =
    editorFont === 'serif'
      ? 'font-serif'
      : editorFont === 'mono'
        ? 'font-mono'
        : 'font-sans';
  const sizeClass =
    editorFontSize === 'sm'
      ? 'text-xs'
      : editorFontSize === 'lg'
        ? 'text-base'
        : 'text-sm';
  const leadingClass =
    editorLineHeight === 'compact'
      ? 'leading-snug'
      : editorLineHeight === 'airy'
        ? 'leading-loose'
        : 'leading-relaxed';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between bg-white dark:bg-[#161922] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <PaletteIcon size={17} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Theme &amp; Typography Studio
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Customize colors, paper surface, and reading comfort live
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance studio"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <XIcon size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
          {/* 1. Light / Dark Mode */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Color Mode
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between transition-colors ${
                  theme === 'light'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold">
                  <SunIcon size={15} />
                  Light Mode
                </span>
                {theme === 'light' && <CheckIcon size={14} />}
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between transition-colors ${
                  theme === 'dark'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold">
                  <MoonIcon size={15} />
                  Dark Mode
                </span>
                {theme === 'dark' && <CheckIcon size={14} />}
              </button>
            </div>
          </section>

          {/* 2. Accent Color */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Accent Color
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {ACCENT_OPTIONS.map((opt) => {
                const active = accentColor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAccentColor(opt.id)}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition-all ${
                      active
                        ? 'border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-50/50 dark:bg-indigo-950/30'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <span
                      className="h-6 w-6 rounded-full flex items-center justify-center text-white shadow-xs"
                      style={{ backgroundColor: opt.swatch }}
                    >
                      {active && <CheckIcon size={12} />}
                    </span>
                    <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Paper & Surface Theme */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Paper &amp; Surface Theme
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {SURFACE_OPTIONS.map((opt) => {
                const active = surfaceTheme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSurfaceTheme(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-50/40 dark:bg-indigo-950/25'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="h-8 rounded-lg overflow-hidden border border-zinc-200/80 dark:border-zinc-700/80 flex mb-2">
                      <div
                        className="w-1/2 h-full"
                        style={{ backgroundColor: opt.lightSwatch }}
                      />
                      <div
                        className="w-1/2 h-full"
                        style={{ backgroundColor: opt.darkSwatch }}
                      />
                    </div>
                    <div className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                      {opt.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 leading-tight mt-0.5">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Editor Typography */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Editor Typography
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Font Family
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
                  {(
                    [
                      { id: 'sans', label: 'Sans', cls: 'font-sans' },
                      { id: 'serif', label: 'Serif', cls: 'font-serif' },
                      { id: 'mono', label: 'Mono', cls: 'font-mono' },
                    ] as Array<{ id: EditorFont; label: string; cls: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEditorFont(f.id)}
                      className={`py-1.5 rounded-lg text-xs font-medium ${f.cls} ${
                        editorFont === f.id
                          ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Font Size
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
                  {(
                    [
                      { id: 'sm', label: 'Small' },
                      { id: 'base', label: 'Default' },
                      { id: 'lg', label: 'Large' },
                    ] as Array<{ id: EditorFontSize; label: string }>
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setEditorFontSize(s.id)}
                      className={`py-1.5 rounded-lg text-xs font-medium ${
                        editorFontSize === s.id
                          ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Line Spacing
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
                  {(
                    [
                      { id: 'compact', label: 'Compact' },
                      { id: 'relaxed', label: 'Relaxed' },
                      { id: 'airy', label: 'Airy' },
                    ] as Array<{ id: EditorLineHeight; label: string }>
                  ).map((lh) => (
                    <button
                      key={lh.id}
                      type="button"
                      onClick={() => setEditorLineHeight(lh.id)}
                      className={`py-1.5 rounded-lg text-xs font-medium ${
                        editorLineHeight === lh.id
                          ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {lh.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Page Width
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setEditorWidth('narrow')}
                    className={`py-1.5 rounded-lg text-xs font-medium ${
                      editorWidth === 'narrow'
                        ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Focused
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorWidth('wide')}
                    className={`py-1.5 rounded-lg text-xs font-medium ${
                      editorWidth === 'wide'
                        ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Full Width
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 5. Live Preview Card */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Live Preview
            </h3>
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#0f1117] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`font-bold text-zinc-900 dark:text-zinc-50 ${fontClass} ${editorFontSize === 'lg' ? 'text-lg' : 'text-base'}`}>
                  Morning Focus Brief
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                  #deep-work
                </span>
              </div>
              <p className={`text-zinc-600 dark:text-zinc-300 ${fontClass} ${sizeClass} ${leadingClass}`}>
                Review quarterly roadmap milestones, capture{' '}
                <code className="font-mono text-[0.88em] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400">
                  [[key-decisions]]
                </code>{' '}
                and export clean vector PDFs straight from your notes.
              </p>
              <div className="pt-1 flex items-center gap-2">
                <span className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold">
                  Accent Button
                </span>
                <span className="text-[11px] text-indigo-600 dark:text-indigo-400 underline underline-offset-2 font-medium">
                  Active Link
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#13151d] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              resetAppearance();
              toast.success('Appearance reset to defaults');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800"
          >
            <RotateCcwIcon size={13} />
            Reset to Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
