import { useState } from 'react';
import type { ChecklistItem } from '../../types';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  TrashIcon,
} from '../ui/Icons';

interface ChecklistPanelProps {
  items: ChecklistItem[];
  disabled?: boolean;
  onChange: (items: ChecklistItem[]) => void;
}

export default function ChecklistPanel({
  items,
  disabled = false,
  onChange,
}: ChecklistPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');

  const completedCount = items.filter((i) => i.completed).length;
  const totalCount = items.length;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim() || disabled) return;
    onChange([
      ...items,
      { text: newTaskText.trim(), completed: false, position: items.length },
    ]);
    setNewTaskText('');
  };

  const handleToggle = (index: number) => {
    if (disabled) return;
    onChange(
      items.map((item, i) =>
        i === index ? { ...item, completed: !item.completed } : item
      )
    );
  };

  const handleTextChange = (index: number, text: string) => {
    if (disabled) return;
    onChange(
      items.map((item, i) => (i === index ? { ...item, text } : item))
    );
  };

  const handleDelete = (index: number) => {
    if (disabled) return;
    onChange(items.filter((_, i) => i !== index));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    if (disabled) return;
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next.map((item, idx) => ({ ...item, position: idx })));
  };

  const handleClearCompleted = () => {
    if (disabled) return;
    onChange(items.filter((item) => !item.completed));
  };

  return (
    <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#13151d]/60 px-6 py-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white"
        >
          {collapsed ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}
          <CheckSquareIcon size={14} className="text-indigo-500" />
          <span>Checklist</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
            {completedCount} / {totalCount}
          </span>
        </button>

        <div className="flex items-center gap-3">
          {totalCount > 0 && (
            <div className="hidden sm:flex items-center gap-2">
              <div className="w-24 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-[11px] tabular-nums text-zinc-400">
                {progressPct}%
              </span>
            </div>
          )}

          {completedCount > 0 && !disabled && (
            <button
              type="button"
              onClick={handleClearCompleted}
              className="text-[11px] text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              Clear completed
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="mt-2.5 space-y-1.5">
          {items.map((item, idx) => (
            <div
              key={item.id ?? `new-${idx}`}
              className="group flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-white dark:hover:bg-[#1a1d27] transition-colors"
            >
              <input
                type="checkbox"
                checked={item.completed}
                disabled={disabled}
                onChange={() => handleToggle(idx)}
                className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600"
              />
              <input
                type="text"
                value={item.text}
                disabled={disabled}
                onChange={(e) => handleTextChange(idx, e.target.value)}
                className={`flex-1 min-w-0 bg-transparent text-xs focus:outline-none ${
                  item.completed
                    ? 'line-through text-zinc-400 dark:text-zinc-500'
                    : 'text-zinc-800 dark:text-zinc-200'
                }`}
              />
              {!disabled && (
                <div
                  // Keep the row focused, or a phone hides these before the tap counts.
                  onMouseDown={(e) => e.preventDefault()}
                  className="hidden group-focus-within:flex group-hover:flex touch:[&>button]:p-2 items-center gap-0.5 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                    title="Move up"
                  >
                    <ArrowUpIcon size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                    title="Move down"
                  >
                    <ArrowDownIcon size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(idx)}
                    className="p-1 text-zinc-400 hover:text-rose-500"
                    title="Delete task"
                  >
                    <TrashIcon size={12} />
                  </button>
                </div>
              )}
            </div>
          ))}

          {!disabled && (
            <form onSubmit={handleAdd} className="flex items-center gap-2 pt-1">
              <PlusIcon size={13} className="text-zinc-400 ml-2 shrink-0" />
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="Add a checklist item and press Enter..."
                className="flex-1 bg-transparent text-xs py-1 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none"
              />
              {newTaskText.trim() && (
                <button
                  type="submit"
                  className="px-2 py-0.5 text-[11px] rounded bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Add
                </button>
              )}
            </form>
          )}
        </div>
      )}
    </div>
  );
}
