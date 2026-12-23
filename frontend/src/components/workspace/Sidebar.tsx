import { useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import type { Folder, NavView, NoteStats, Tag, User } from '../../types';
import { getNoteTemplates } from '../../utils/templates';
import type { NoteTemplate } from '../../utils/templates';
import {
  ArchiveIcon,
  BarChartIcon,
  BookmarkIcon,
  BookOpenIcon,
  CalendarIcon,
  ChevronDownIcon,
  CloudIcon,
  CompassIcon,
  FileTextIcon,
  GlobeIcon,
  GraduationCapIcon,
  HomeIcon,
  InboxIcon,
  KanbanIcon,
  LogOutIcon,
  MoonIcon,
  NetworkIcon,
  PaletteIcon,
  PanelLeftIcon,
  PenToolIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SmartphoneIcon,
  SparklesIcon,
  StarIcon,
  SunIcon,
  TrashIcon,
  UploadIcon,
  WalletIcon,
  WrenchIcon,
  XIcon,
} from '../ui/Icons';

const PRESET_COLORS = [
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
];

const FOLDER_ICONS = ['📁', '📓', '💼', '🚀', '💡', '📚', '🎯', '🌿'];

interface SidebarProps {
  user: User | null;
  stats?: NoteStats;
  folders: Folder[];
  tags: Tag[];
  onCreateNote: (template?: NoteTemplate) => void;
  onCreateFolder: (data: { name: string; icon: string; color: string }) => Promise<void>;
  onDeleteFolder: (id: number) => Promise<void>;
  onCreateTag: (name: string, color: string) => Promise<void>;
  onDeleteTag: (id: number) => Promise<void>;
  onOpenImportHtml: () => void;
  onOpenTemplateGallery?: () => void;
  onOpenAppearance?: () => void;
  onStartTour?: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  isOnline?: boolean;
  pendingSyncCount?: number;
  canInstallApp?: boolean;
  isIosInstallable?: boolean;
  onInstallApp?: () => void;
}

export default function Sidebar({
  user,
  stats,
  folders,
  tags,
  onCreateNote,
  onCreateFolder,
  onDeleteFolder,
  onCreateTag,
  onDeleteTag,
  onOpenImportHtml,
  onOpenTemplateGallery,
  onOpenAppearance,
  onStartTour,
  onOpenSettings,
  onLogout,
  isOnline = true,
  pendingSyncCount = 0,
  canInstallApp = false,
  isIosInstallable = false,
  onInstallApp,
}: SidebarProps) {
  const {
    theme,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    activeView,
    activeFolderId,
    activeTagId,
    setView,
    setCommandPaletteOpen,
    openToolGuide,
  } = useUIStore();

  const [showTemplates, setShowTemplates] = useState(false);
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderIcon, setFolderIcon] = useState('📁');
  const [folderColor, setFolderColor] = useState('#6366f1');

  const [showTagForm, setShowTagForm] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('#6366f1');
  const [showIosTip, setShowIosTip] = useState(false);

  const templates = getNoteTemplates();

  const handleFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    await onCreateFolder({
      name: folderName.trim(),
      icon: folderIcon,
      color: folderColor,
    });
    setFolderName('');
    setShowFolderForm(false);
  };

  const handleTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    await onCreateTag(tagName.trim(), tagColor);
    setTagName('');
    setShowTagForm(false);
  };

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
      isActive
        ? 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 font-medium'
        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
    }`;

  const renderPrimaryNav = (
    view: NavView,
    label: string,
    icon: React.ReactNode,
    count?: number
  ) => (
    <button
      key={view}
      type="button"
      data-tour={`nav-${view}`}
      onClick={() => setView(view)}
      className={navItemClass(activeView === view)}
    >
      <span className="flex items-center gap-2.5 truncate">
        <span className="text-zinc-500 dark:text-zinc-400 shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {count !== undefined && (
        <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
          {count}
        </span>
      )}
    </button>
  );

  const sidebarContent = (
    <aside className="w-64 h-full flex flex-col bg-[#f7f8fa] dark:bg-[#13151d] border-r border-zinc-200/80 dark:border-zinc-800/80 select-none">
      {/* Top workspace header */}
      <div className="h-12 px-3 flex items-center justify-between border-b border-zinc-200/60 dark:border-zinc-800/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-6 w-6 rounded-md bg-indigo-600 text-white flex items-center justify-center text-xs font-semibold shrink-0">
            <SparklesIcon size={13} />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Daily Notes
            </div>
            {user?.email && (
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                {user.email}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {onOpenAppearance && (
            <button
              type="button"
              data-tour="appearance"
              onClick={onOpenAppearance}
              title="Theme & Typography Studio"
              className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:text-zinc-400 dark:hover:text-indigo-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
            >
              <PaletteIcon size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
          >
            {theme === 'dark' ? <SunIcon size={14} /> : <MoonIcon size={14} />}
          </button>
          <button
            type="button"
            onClick={() => {
              if (mobileSidebarOpen) setMobileSidebarOpen(false);
              else toggleSidebar();
            }}
            title="Collapse sidebar (⌘\)"
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
          >
            {mobileSidebarOpen ? <XIcon size={14} /> : <PanelLeftIcon size={14} />}
          </button>
        </div>
      </div>

      {/* Quick Search & Create */}
      <div className="p-3 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#0f1117] text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 text-xs transition-colors"
        >
          <span className="flex items-center gap-2">
            <SearchIcon size={13} />
            <span>Search or jump...</span>
          </span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border border-zinc-200/60 dark:border-zinc-700/60">
            ⌘K
          </kbd>
        </button>

        <div className="relative flex gap-1" data-tour="new-note">
          <button
            type="button"
            onClick={() => {
              setShowTemplates(false);
              onCreateNote();
            }}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-sm transition-colors"
          >
            <PlusIcon size={14} />
            <span>New Note</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            title="New from template"
            className="px-2 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs transition-colors"
          >
            <ChevronDownIcon size={14} />
          </button>

          {showTemplates && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#1a1d27] shadow-lg p-1.5 space-y-0.5">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Templates
              </div>
              {templates.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setShowTemplates(false);
                    onCreateNote(tpl);
                  }}
                  className="w-full flex items-start gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <span className="text-sm leading-5">{tpl.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-800 dark:text-zinc-100 truncate">
                      {tpl.name}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {tpl.description}
                    </div>
                  </div>
                </button>
              ))}
              {onOpenTemplateGallery && (
                <button
                  type="button"
                  onClick={() => {
                    setShowTemplates(false);
                    setMobileSidebarOpen(false);
                    onOpenTemplateGallery();
                  }}
                  className="w-full mt-1 pt-1.5 border-t border-zinc-200/80 dark:border-zinc-800 px-2 py-1.5 rounded-lg text-center text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                >
                  Browse All {templates.length} Templates →
                </button>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            onOpenImportHtml();
          }}
          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#0f1117] hover:border-indigo-400 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors"
        >
          <UploadIcon size={13} className="text-indigo-500" />
          <span>Import HTML Files</span>
        </button>
      </div>

      {/* Scrollable Nav */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-5">
        {/* Core Views */}
        <div className="space-y-0.5">
          {renderPrimaryNav('hub', 'Command Hub', <HomeIcon size={14} />)}
          {renderPrimaryNav('search', 'Keyword Search', <SearchIcon size={14} />)}
          {renderPrimaryNav('today', 'Today', <SparklesIcon size={14} />, stats?.today)}
          {renderPrimaryNav('all', 'All Notes', <FileTextIcon size={14} />, stats?.all)}
          {renderPrimaryNav('html', 'HTML Files', <GlobeIcon size={14} />, stats?.html)}
          {renderPrimaryNav('files', 'Cloud Files', <CloudIcon size={14} />)}
          {renderPrimaryNav('favorites', 'Favorites', <StarIcon size={14} />, stats?.favorites)}
        </div>

        {/* Daily OS Tools */}
        <div>
          <div className="px-2 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Daily OS Tools
            </span>
          </div>
          <div className="space-y-0.5">
            {renderPrimaryNav('board', 'Task Board', <KanbanIcon size={14} />)}
            {renderPrimaryNav('canvas', 'Canvas Studio', <PenToolIcon size={14} />)}
            {renderPrimaryNav('graph', 'Knowledge Graph', <NetworkIcon size={14} />)}
            {renderPrimaryNav('study', 'Read & Study', <GraduationCapIcon size={14} />)}
            {renderPrimaryNav('vault', 'Vault & Snippets', <BookmarkIcon size={14} />)}
            {renderPrimaryNav('finance', 'Money & Bills', <WalletIcon size={14} />)}
            {renderPrimaryNav('toolkit', 'Work Toolkit', <WrenchIcon size={14} />)}
            {renderPrimaryNav('calendar', 'Calendar', <CalendarIcon size={14} />)}
            {renderPrimaryNav('insights', 'Insights', <BarChartIcon size={14} />)}
          </div>
        </div>

        {/* Notebooks / Folders */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Notebooks
            </span>
            <button
              type="button"
              onClick={() => setShowFolderForm((v) => !v)}
              title="New notebook"
              className="p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
            >
              <PlusIcon size={13} />
            </button>
          </div>

          {showFolderForm && (
            <form
              onSubmit={handleFolderSubmit}
              className="mb-2 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1117] space-y-2"
            >
              <input
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="Notebook name..."
                autoFocus
                className="w-full px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
              <div className="flex items-center justify-between gap-1">
                <div className="flex gap-1">
                  {FOLDER_ICONS.slice(0, 5).map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setFolderIcon(ic)}
                      className={`text-xs p-1 rounded ${
                        folderIcon === ic
                          ? 'bg-indigo-100 dark:bg-indigo-900/50'
                          : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  {PRESET_COLORS.slice(0, 4).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFolderColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-3.5 h-3.5 rounded-full ${
                        folderColor === c ? 'ring-2 ring-offset-1 ring-zinc-400' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowFolderForm(false)}
                  className="px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 text-[11px] rounded bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {folders.map((folder) => {
              const active = activeView === 'folder' && activeFolderId === folder.id;
              return (
                <div key={folder.id} className="group flex items-center">
                  <button
                    type="button"
                    onClick={() => setView('folder', { folderId: folder.id })}
                    className={navItemClass(active)}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className="text-sm leading-none">{folder.icon}</span>
                      <span className="truncate">{folder.name}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500 group-hover:hidden">
                        {folder.noteCount ?? 0}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFolder(folder.id);
                    }}
                    title="Delete notebook"
                    className="hidden touch:inline-flex touch:p-2 group-hover:inline-flex p-1 ml-0.5 rounded text-zinc-400 hover:text-rose-500"
                  >
                    <TrashIcon size={12} />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setView('folder', { folderId: 'unfiled' })}
              className={navItemClass(activeView === 'folder' && activeFolderId === 'unfiled')}
            >
              <span className="flex items-center gap-2 truncate">
                <InboxIcon size={14} className="text-zinc-400" />
                <span>Unfiled</span>
              </span>
              {stats?.unfiled !== undefined && (
                <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                  {stats.unfiled}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tags */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Tags
            </span>
            <button
              type="button"
              onClick={() => setShowTagForm((v) => !v)}
              title="New tag"
              className="p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
            >
              <PlusIcon size={13} />
            </button>
          </div>

          {showTagForm && (
            <form
              onSubmit={handleTagSubmit}
              className="mb-2 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1117] space-y-2"
            >
              <input
                type="text"
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder="Tag name..."
                autoFocus
                className="w-full px-2 py-1 text-xs rounded border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
              <div className="flex items-center gap-1.5">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setTagColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-3.5 h-3.5 rounded-full ${
                      tagColor === c ? 'ring-2 ring-offset-1 ring-zinc-400' : ''
                    }`}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowTagForm(false)}
                  className="px-2 py-1 text-[11px] text-zinc-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 text-[11px] rounded bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          {tags.length === 0 ? (
            <p className="px-2.5 py-1 text-[11px] text-zinc-400 dark:text-zinc-500">
              No tags yet
            </p>
          ) : (
            <div className="space-y-0.5">
              {tags.map((tag) => {
                const active = activeView === 'tag' && activeTagId === tag.id;
                return (
                  <div key={tag.id} className="group flex items-center">
                    <button
                      type="button"
                      onClick={() => setView('tag', { tagId: tag.id })}
                      className={navItemClass(active)}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: tag.color }}
                        />
                        <span className="truncate">#{tag.name}</span>
                      </span>
                      <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500 group-hover:hidden">
                        {tag.noteCount ?? 0}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTag(tag.id);
                      }}
                      title="Delete tag"
                      className="hidden touch:inline-flex touch:p-2 group-hover:inline-flex p-1 ml-0.5 rounded text-zinc-400 hover:text-rose-500"
                    >
                      <TrashIcon size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            onOpenImportHtml();
          }}
          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#0f1117] hover:border-indigo-400 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors"
        >
          <UploadIcon size={13} className="text-indigo-500" />
          <span>Import HTML Files</span>
        </button>
      </div>

      {/* Footer: Archive, Trash, Install App, Status, Settings, Sign Out */}
      <div className="p-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-0.5 shrink-0">
        {renderPrimaryNav('archived', 'Archive', <ArchiveIcon size={14} />, stats?.archived)}
        {renderPrimaryNav('trash', 'Trash', <TrashIcon size={14} />, stats?.trash)}

        {(canInstallApp || isIosInstallable) && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                if (canInstallApp && onInstallApp) {
                  onInstallApp();
                } else {
                  setShowIosTip((v) => !v);
                }
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-950/80 transition-colors"
            >
              <SmartphoneIcon size={14} />
              <span>Install App</span>
            </button>
            {showIosTip && isIosInstallable && !canInstallApp && (
              <div className="mt-1 px-2.5 py-2 rounded-lg bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-300 leading-snug">
                Tap Safari&apos;s <strong>Share</strong> icon, then choose{' '}
                <strong>Add to Home Screen</strong>.
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between px-2.5 py-1 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span>
              {isOnline
                ? pendingSyncCount > 0
                  ? `Syncing (${pendingSyncCount})`
                  : 'Online'
                : `Offline${pendingSyncCount > 0 ? ` · ${pendingSyncCount} pending` : ''}`}
            </span>
          </span>
        </div>

        {onStartTour && (
          <button
            type="button"
            onClick={() => {
              setMobileSidebarOpen(false);
              onStartTour();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/35 transition-colors font-medium"
          >
            <CompassIcon size={14} />
            <span>Feature Tour</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            openToolGuide('catalog');
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
        >
          <BookOpenIcon size={14} />
          <span>All-Tools Guide</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            onOpenSettings();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
        >
          <SettingsIcon size={14} />
          <span>Settings</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileSidebarOpen(false);
            onLogout();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
        >
          <LogOutIcon size={14} />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop sidebar */}
      {!sidebarCollapsed && (
        <div className="hidden md:block h-full shrink-0">{sidebarContent}</div>
      )}

      {/* Mobile drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
