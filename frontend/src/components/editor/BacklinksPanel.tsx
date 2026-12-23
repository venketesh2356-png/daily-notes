import { useMemo, useState } from 'react';
import type { Note } from '../../types';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  Link2Icon,
  PlusIcon,
} from '../ui/Icons';

interface BacklinksPanelProps {
  currentNote: Note;
  content: string;
  allNotes: Note[];
  onOpenOrCreateWikiLink: (title: string) => void;
}

export default function BacklinksPanel({
  currentNote,
  content,
  allNotes,
  onOpenOrCreateWikiLink,
}: BacklinksPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  // Reads the text of every note, so it does not run again on each key press.
  const { incoming, titleSet } = useMemo(() => {
    const currentTitleLower = (currentNote.title || '').trim().toLowerCase();

    // Incoming backlinks: other notes containing [[currentNote.title]]
    const incomingMatches: Note[] = [];
    if (currentTitleLower && currentTitleLower !== 'untitled note') {
      const needle = `[[${currentTitleLower}]]`;
      for (const n of allNotes) {
        if (n.id === currentNote.id) continue;
        if (n.content.toLowerCase().includes(needle)) {
          incomingMatches.push(n);
        }
      }
    }

    const titles = new Set(
      allNotes.map((n) => n.title.trim().toLowerCase()).filter(Boolean)
    );
    return { incoming: incomingMatches, titleSet: titles };
  }, [currentNote.id, currentNote.title, allNotes]);

  // Outgoing [[Wiki-Links]] inside current note content
  const outgoing = useMemo(() => {
    const outgoingTitles: { title: string; exists: boolean }[] = [];
    const seen = new Set<string>();
    const regex = /\[\[([^\]\n]+)\]\]/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const raw = match[1].trim();
      const key = raw.toLowerCase();
      if (!raw || seen.has(key)) continue;
      seen.add(key);
      outgoingTitles.push({ title: raw, exists: titleSet.has(key) });
    }

    return outgoingTitles;
  }, [content, titleSet]);

  if (incoming.length === 0 && outgoing.length === 0) {
    return null;
  }

  return (
    <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-[#13151d]/40 px-6 py-2.5">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
      >
        {collapsed ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}
        <Link2Icon size={13} className="text-indigo-500" />
        <span>Links & Backlinks</span>
        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
          {incoming.length + outgoing.length}
        </span>
      </button>

      {!collapsed && (
        <div className="mt-2 flex flex-wrap gap-4 text-xs">
          {incoming.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Linked Mentions ({incoming.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {incoming.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onOpenOrCreateWikiLink(note.title)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#1a1d27] border border-zinc-200 dark:border-zinc-800 hover:border-indigo-400 text-zinc-700 dark:text-zinc-200 transition-colors"
                  >
                    <span>{note.icon || '📝'}</span>
                    <span>{note.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {outgoing.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Outgoing Wiki-Links ({outgoing.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {outgoing.map((link) => (
                  <button
                    key={link.title}
                    type="button"
                    onClick={() => onOpenOrCreateWikiLink(link.title)}
                    title={link.exists ? 'Open note' : 'Create linked note'}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border transition-colors ${
                      link.exists
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300'
                        : 'bg-white dark:bg-[#1a1d27] border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:border-indigo-400'
                    }`}
                  >
                    {!link.exists && <PlusIcon size={11} />}
                    <span>{link.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
