import { useMemo, useState } from 'react';
import { useEscape } from '../../hooks/useEscape';
import {
  getNoteTemplates,
  type NoteTemplate,
  type TemplateCategory,
} from '../../utils/templates';
import MarkdownPreview from '../editor/MarkdownPreview';
import { CheckSquareIcon, SearchIcon, SparklesIcon, XIcon } from '../ui/Icons';

interface TemplateGalleryModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: NoteTemplate) => void;
}

const CATEGORIES: Array<'All' | TemplateCategory> = [
  'All',
  'Core',
  'Work',
  'Study',
  'Personal',
  'Finance',
];

const CAT_BADGE_CLASSES: Record<TemplateCategory, string> = {
  Core: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300',
  Work: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
  Study: 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300',
  Personal:
    'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
  Finance: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
};

export default function TemplateGalleryModal({
  open,
  onClose,
  onSelectTemplate,
}: TemplateGalleryModalProps) {
  const templates = useMemo(() => getNoteTemplates(), []);
  const [category, setCategory] = useState<'All' | TemplateCategory>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('daily-journal');

  useEscape(onClose, open);

  if (!open) return null;

  const q = search.trim().toLowerCase();
  const filtered = templates.filter((tpl) => {
    if (category !== 'All' && tpl.category !== category) return false;
    if (
      q &&
      !tpl.name.toLowerCase().includes(q) &&
      !tpl.description.toLowerCase().includes(q) &&
      !tpl.category.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const activeTemplate =
    filtered.find((t) => t.id === selectedId) ?? filtered[0] ?? templates[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[82vh] max-h-[700px] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-indigo-600/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <SparklesIcon size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Template Gallery ({templates.length} Ready-Made Pages)
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Start meetings, study notes, trips, weekly reviews &amp; project specs in 1 click
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <SearchIcon
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search templates..."
                className="pl-8 pr-3 py-1.5 w-44 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="px-5 py-2.5 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#13151d] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Split Body: Template Grid + Live Preview */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <div className="w-full md:w-5/12 lg:w-4/12 border-b md:border-b-0 md:border-r border-zinc-200/80 dark:border-zinc-800 overflow-y-auto p-3 space-y-1.5 shrink-0 max-h-[38vh] md:max-h-none">
            {filtered.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-400">
                No templates match your search.
              </div>
            ) : (
              filtered.map((tpl) => {
                const selected = activeTemplate?.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedId(tpl.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/35'
                        : 'border-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <span className="text-xl leading-6 shrink-0">{tpl.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {tpl.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold shrink-0 ${CAT_BADGE_CLASSES[tpl.category]}`}
                        >
                          {tpl.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                        {tpl.description}
                      </p>
                      {tpl.checklistItems.length > 0 && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-zinc-400">
                          <CheckSquareIcon size={10} />
                          <span>{tpl.checklistItems.length} starter tasks</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Live Preview */}
          <div className="flex-1 min-h-0 flex flex-col bg-zinc-50/40 dark:bg-[#0f1117]">
            <div className="px-6 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between gap-3 bg-white dark:bg-[#161922] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-2xl">{activeTemplate.icon}</span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {activeTemplate.title}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {activeTemplate.description}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectTemplate(activeTemplate);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs shrink-0"
              >
                Use Template
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {activeTemplate.content ? (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-5 text-sm">
                  <MarkdownPreview content={activeTemplate.content} />
                </div>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 p-10 text-center text-xs text-zinc-400">
                  Starts with a clean, blank page ready for writing or voice dictation.
                </div>
              )}

              {activeTemplate.checklistItems.length > 0 && (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#161922] p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Starter Checklist ({activeTemplate.checklistItems.length})
                  </div>
                  <ul className="space-y-1.5">
                    {activeTemplate.checklistItems.map((item, idx) => (
                      <li
                        key={`${item.text}-${idx}`}
                        className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300"
                      >
                        <span className="w-3.5 h-3.5 rounded border border-zinc-300 dark:border-zinc-600 shrink-0" />
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
