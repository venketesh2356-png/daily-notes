import { filterSlashCommands, type SlashCommandItem } from './slashCommands';

interface SlashCommandMenuProps {
  query: string;
  activeIndex: number;
  onSelect: (item: SlashCommandItem) => void;
  onHover: (index: number) => void;
}

export default function SlashCommandMenu({
  query,
  activeIndex,
  onSelect,
  onHover,
}: SlashCommandMenuProps) {
  const items = filterSlashCommands(query);

  return (
    <div className="w-72 max-h-64 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl p-1.5">
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
        Insert Block {query ? `— "${query}"` : ''}
      </div>
      {items.length === 0 ? (
        <div className="px-3 py-4 text-xs text-zinc-400 text-center">
          No matching block
        </div>
      ) : (
        <div className="space-y-0.5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item);
              }}
              onMouseEnter={() => onHover(idx)}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                idx === activeIndex
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                  : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
              }`}
            >
              <span className="p-1.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-300 shrink-0">
                {item.icon}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-medium truncate">{item.label}</div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {item.description}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
