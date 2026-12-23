import { useUIStore } from '../../store/uiStore';
import { PanelLeftIcon } from './Icons';

/** Opens the side menu on phones, where the sidebar is hidden. */
export default function MobileMenuButton() {
  const setMobileSidebarOpen = useUIStore((s) => s.setMobileSidebarOpen);
  return (
    <button
      type="button"
      onClick={() => setMobileSidebarOpen(true)}
      aria-label="Open menu"
      className="md:hidden p-1.5 -ml-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
    >
      <PanelLeftIcon size={16} />
    </button>
  );
}
