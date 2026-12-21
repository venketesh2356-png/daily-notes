import type { Folder, NavView, Note, Tag } from '../../types';
import { getViewLabel, isOsFullView } from '../../utils/navigation';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  HomeIcon,
} from '../ui/Icons';

interface NavigationBarProps {
  activeView: NavView;
  activeFolderId: number | 'unfiled' | null;
  activeTagId: number | null;
  selectedNote: Note | null;
  folders: Folder[];
  tags: Tag[];
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  onGoHome: () => void;
  onGoToViewList: () => void;
}

export default function NavigationBar({
  activeView,
  activeFolderId,
  activeTagId,
  selectedNote,
  folders,
  tags,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  onGoHome,
  onGoToViewList,
}: NavigationBarProps) {
  const showNoteCrumb = Boolean(selectedNote && !isOsFullView(activeView));

  const sectionLabel = (() => {
    if (activeView === 'folder') {
      if (activeFolderId === 'unfiled') return 'Unfiled';
      const folder = folders.find((f) => f.id === activeFolderId);
      return folder ? `${folder.icon} ${folder.name}` : 'Notebook';
    }
    if (activeView === 'tag') {
      const tag = tags.find((t) => t.id === activeTagId);
      return tag ? `#${tag.name}` : 'Tag';
    }
    return getViewLabel(activeView);
  })();

  const btnBase =
    'inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors shrink-0';
  const btnEnabled =
    'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 active:scale-95';
  const btnDisabled =
    'text-zinc-300 dark:text-zinc-600 cursor-not-allowed';

  return (
    <nav
      aria-label="Workspace navigation"
      className="h-9 px-2 sm:px-3 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-[#f7f8fa]/85 dark:bg-[#11131b]/95 flex items-center justify-between gap-2 shrink-0 select-none"
    >
      <div className="flex items-center gap-1 min-w-0 flex-1">
        {/* History Back / Forward Buttons */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onGoBack}
            disabled={!canGoBack}
            aria-label="Go back"
            title={
              canGoBack
                ? 'Back (Alt+← / ⌘[)'
                : 'No previous page'
            }
            className={`${btnBase} ${canGoBack ? btnEnabled : btnDisabled}`}
          >
            <ArrowLeftIcon size={14} />
          </button>
          <button
            type="button"
            onClick={onGoForward}
            disabled={!canGoForward}
            aria-label="Go forward"
            title={
              canGoForward
                ? 'Forward (Alt+→ / ⌘])'
                : 'No next page'
            }
            className={`${btnBase} ${canGoForward ? btnEnabled : btnDisabled}`}
          >
            <ArrowRightIcon size={14} />
          </button>
        </div>

        <span className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 mx-1 shrink-0" />

        {/* Clickable Breadcrumb Trail */}
        <div className="flex items-center gap-1 text-[11px] min-w-0 overflow-hidden">
          {activeView === 'hub' ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 font-medium text-zinc-700 dark:text-zinc-200 truncate">
              <HomeIcon size={12} className="text-indigo-500 shrink-0" />
              <span className="truncate">Command Hub</span>
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={onGoHome}
                title="Go to Command Hub"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors shrink-0"
              >
                <HomeIcon size={12} />
                <span className="hidden sm:inline">Hub</span>
              </button>

              <ChevronRightIcon
                size={12}
                className="text-zinc-300 dark:text-zinc-600 shrink-0"
              />

              {showNoteCrumb ? (
                <>
                  <button
                    type="button"
                    onClick={onGoToViewList}
                    title={`Back to ${sectionLabel} list`}
                    className="px-1.5 py-0.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors truncate max-w-[120px] sm:max-w-[180px]"
                  >
                    {sectionLabel}
                  </button>
                  <ChevronRightIcon
                    size={12}
                    className="text-zinc-300 dark:text-zinc-600 shrink-0"
                  />
                  <span className="px-1.5 py-0.5 font-medium text-zinc-900 dark:text-zinc-100 truncate min-w-0">
                    {selectedNote?.icon ? `${selectedNote.icon} ` : ''}
                    {selectedNote?.title || 'Untitled Note'}
                  </span>
                </>
              ) : (
                <span className="px-1.5 py-0.5 font-medium text-zinc-900 dark:text-zinc-100 truncate min-w-0">
                  {sectionLabel}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="hidden lg:flex items-center gap-1.5 text-[10px] text-zinc-400 dark:text-zinc-500 shrink-0">
        <span className="px-1.5 py-0.5 rounded bg-zinc-200/50 dark:bg-zinc-800/70 font-mono">
          Alt+←/→
        </span>
      </div>
    </nav>
  );
}
