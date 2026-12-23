import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { notesApi } from '../../api/notes';
import { useFileLinks, withPicturesInside } from '../../hooks/useFileLinks';
import type { Note } from '../../types';
import {
  downloadHtmlDocument,
  extractRawHtml,
  isChunkedContent,
  isHtmlDocument,
  openHtmlInNewTab,
} from '../../utils/htmlImport';
import { isEncryptedContent } from '../../utils/noteCrypto';
import { withOfflineCache } from '../../utils/offlineStore';
import {
  ArrowLeftRightIcon,
  CheckIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  LockIcon,
  XIcon,
} from '../ui/Icons';
import MarkdownPreview from './MarkdownPreview';

interface SplitReferencePaneProps {
  splitNoteId: number | null;
  allNotes: Note[];
  onSelectSplitNote: (id: number) => void;
  onSwapWithMain: () => void;
  onOpenAsMain: (note: Note) => void;
  onClose: () => void;
}

export default function SplitReferencePane({
  splitNoteId,
  allNotes,
  onSelectSplitNote,
  onSwapWithMain,
  onOpenAsMain,
  onClose,
}: SplitReferencePaneProps) {
  const noteInList = useMemo(
    () => allNotes.find((n) => n.id === splitNoteId) ?? null,
    [allNotes, splitNoteId]
  );

  const needsFullFetch = Boolean(
    splitNoteId !== null &&
      splitNoteId > 0 &&
      (!noteInList || isChunkedContent(noteInList.content))
  );

  const { data: fetchedNote, isFetching } = useQuery({
    queryKey: ['note', splitNoteId],
    queryFn: () =>
      withOfflineCache(`note:${splitNoteId}`, () =>
        notesApi.getNoteById(splitNoteId!)
      ),
    enabled: needsFullFetch,
  });

  const activeNote: Note | null = useMemo(() => {
    if (fetchedNote && fetchedNote.id === splitNoteId) return fetchedNote;
    return noteInList;
  }, [fetchedNote, splitNoteId, noteInList]);

  const regularNotes = useMemo(
    () => allNotes.filter((n) => !isHtmlDocument(n.content)),
    [allNotes]
  );
  const htmlNotes = useMemo(
    () => allNotes.filter((n) => isHtmlDocument(n.content)),
    [allNotes]
  );

  const isHtml = activeNote ? isHtmlDocument(activeNote.content) : false;
  const isEncrypted = activeNote ? isEncryptedContent(activeNote.content) : false;
  const isStillChunked = activeNote ? isChunkedContent(activeNote.content) : false;
  const rawHtml = activeNote && isHtml ? extractRawHtml(activeNote.content) : '';
  const { text: linkedHtml } = useFileLinks(rawHtml);

  const handleOpenWikiLink = (title: string) => {
    const key = title.trim().toLowerCase();
    const match = allNotes.find((n) => n.title.trim().toLowerCase() === key);
    if (match) {
      onSelectSplitNote(match.id);
    }
  };

  return (
    <section className="w-full min-w-0 h-full flex flex-col border-l border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-[#0c0e14] overflow-hidden">
      {/* Header Bar */}
      <header className="h-12 px-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#11131b] flex items-center gap-2 shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 shrink-0">
          Reference
        </span>

        <select
          value={splitNoteId ?? ''}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (!Number.isNaN(val) && val !== 0) {
              onSelectSplitNote(val);
            }
          }}
          aria-label="Select reference note"
          className="flex-1 min-w-0 px-2 py-1 rounded-lg text-xs border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-400"
        >
          <option value="" disabled>
            Choose a note or HTML doc…
          </option>
          {regularNotes.length > 0 && (
            <optgroup label="Notes">
              {regularNotes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.icon ? `${n.icon} ` : ''}
                  {n.title || 'Untitled Note'}
                </option>
              ))}
            </optgroup>
          )}
          {htmlNotes.length > 0 && (
            <optgroup label="HTML Documents">
              {htmlNotes.map((n) => (
                <option key={n.id} value={n.id}>
                  🌐 {n.title || 'HTML Document'}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        {activeNote && isHtml && !isStillChunked && (
          <>
            <button
              type="button"
              onClick={() => openHtmlInNewTab(linkedHtml)}
              title="Open HTML in new tab"
              className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <ExternalLinkIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                void withPicturesInside(rawHtml).then((html) =>
                  downloadHtmlDocument(activeNote.title, html)
                )
              }
              title="Download .html"
              className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <DownloadIcon size={14} />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onSwapWithMain}
          disabled={!activeNote}
          title="Swap with main editor"
          className="p-1.5 rounded-md text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 shrink-0"
        >
          <ArrowLeftRightIcon size={14} />
        </button>

        {activeNote && (
          <button
            type="button"
            onClick={() => onOpenAsMain(activeNote)}
            title="Open as main note"
            className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 shrink-0"
          >
            Edit
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          title="Close split view"
          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
        >
          <XIcon size={14} />
        </button>
      </header>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {!activeNote ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-500 dark:text-zinc-400">
            <FileTextIcon size={28} className="mb-2 opacity-50" />
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
              Select a note or HTML file to view side-by-side
            </p>
            <p className="text-[11px] mt-1">
              Use the dropdown above while writing in the main editor.
            </p>
          </div>
        ) : isStillChunked && isFetching ? (
          <div className="flex-1 flex items-center justify-center text-xs text-zinc-500">
            Loading full document from cloud storage…
          </div>
        ) : isEncrypted ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
              <LockIcon size={22} />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {activeNote.title || 'Encrypted Note'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
              This note is protected with zero-knowledge AES-256-GCM encryption. Open it in the main editor to unlock and read.
            </p>
            <button
              type="button"
              onClick={() => onOpenAsMain(activeNote)}
              className="mt-4 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
            >
              Open in Main Editor to Unlock
            </button>
          </div>
        ) : isHtml ? (
          <iframe
            title={activeNote.title || 'Reference HTML Document'}
            srcDoc={linkedHtml}
            sandbox="allow-scripts allow-downloads allow-popups"
            className="w-full h-full bg-white border-0"
          />
        ) : (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="border-b border-zinc-200/70 dark:border-zinc-800/70 pb-3">
              <div className="flex items-center gap-2">
                {activeNote.icon && <span className="text-xl">{activeNote.icon}</span>}
                <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                  {activeNote.title || 'Untitled Note'}
                </h2>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                {activeNote.folder && (
                  <span>
                    {activeNote.folder.icon} {activeNote.folder.name}
                  </span>
                )}
                <span>
                  Updated {new Date(activeNote.updatedAt).toLocaleDateString()}
                </span>
              </div>
            </div>

            {activeNote.content.trim() ? (
              <MarkdownPreview
                content={activeNote.content}
                onOpenWikiLink={handleOpenWikiLink}
              />
            ) : (
              <p className="text-xs italic text-zinc-400">This note is empty.</p>
            )}

            {activeNote.checklistItems && activeNote.checklistItems.length > 0 && (
              <div className="pt-4 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Checklist ({activeNote.checklistItems.filter((c) => c.completed).length}/
                  {activeNote.checklistItems.length})
                </div>
                <ul className="space-y-1.5">
                  {activeNote.checklistItems.map((item, idx) => (
                    <li
                      key={item.id ?? idx}
                      className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300"
                    >
                      <span
                        className={`mt-0.5 h-3.5 w-3.5 rounded flex items-center justify-center border shrink-0 ${
                          item.completed
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-zinc-300 dark:border-zinc-600'
                        }`}
                      >
                        {item.completed && <CheckIcon size={10} />}
                      </span>
                      <span className={item.completed ? 'line-through text-zinc-400' : ''}>
                        {item.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
