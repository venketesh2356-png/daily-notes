import { useUIStore } from '../../store/uiStore';
import type { ToolGuideId } from '../../utils/toolGuides';
import { HelpCircleIcon } from './Icons';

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

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => openToolGuide(guideId)}
        title="How to use this tool & examples"
        aria-label="How to use this tool"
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
      title="How to use this tool & examples"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/35 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${className}`}
    >
      <HelpCircleIcon size={13} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
