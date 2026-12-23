import { useState } from 'react';
import { useEscape } from '../../hooks/useEscape';
import { useFileLinks, withPicturesInside } from '../../hooks/useFileLinks';
import {
  downloadHtmlDocument,
  formatByteSize,
  htmlToMarkdown,
  openHtmlInNewTab,
} from '../../utils/htmlImport';
import {
  CodeIcon,
  DownloadIcon,
  ExternalLinkIcon,
  EyeIcon,
  GlobeIcon,
  MaximizeIcon,
  MinimizeIcon,
  SparklesIcon,
} from '../ui/Icons';

interface HtmlDocumentViewerProps {
  title: string;
  rawHtml: string;
  readOnly?: boolean;
  onUpdateRawHtml: (nextRawHtml: string) => void;
  onConvertToEditableNote: (title: string, markdown: string) => Promise<void>;
}

export default function HtmlDocumentViewer({
  title,
  rawHtml,
  readOnly = false,
  onUpdateRawHtml,
  onConvertToEditableNote,
}: HtmlDocumentViewerProps) {
  const { text: linkedHtml } = useFileLinks(rawHtml);
  const [viewMode, setViewMode] = useState<'preview' | 'source'>('preview');
  const [fullscreen, setFullscreen] = useState(false);
  useEscape(() => setFullscreen(false), fullscreen);
  const [converting, setConverting] = useState(false);

  const byteSize = new Blob([rawHtml]).size;

  const handleConvert = async () => {
    setConverting(true);
    try {
      const md = htmlToMarkdown(rawHtml);
      await onConvertToEditableNote(`${title} (Editable)`, md);
    } finally {
      setConverting(false);
    }
  };

  const toolbar = (
    <div className="px-4 py-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60 text-[11px] font-medium">
          <GlobeIcon size={12} />
          <span>Saved HTML</span>
        </span>
        <span className="text-[11px] text-zinc-400 tabular-nums">
          {formatByteSize(byteSize)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center p-0.5 rounded-lg bg-zinc-200/70 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
              viewMode === 'preview'
                ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <EyeIcon size={12} />
            <span>Live View</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('source')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
              viewMode === 'source'
                ? 'bg-white dark:bg-[#232736] text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <CodeIcon size={12} />
            <span>HTML Source</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleConvert()}
          disabled={converting || readOnly}
          title="Create an editable Visual Block copy without modifying this HTML"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium disabled:opacity-50"
        >
          <SparklesIcon size={12} />
          <span>{converting ? 'Converting...' : 'Convert to Editable'}</span>
        </button>

        <button
          type="button"
          onClick={() => openHtmlInNewTab(linkedHtml)}
          title="Open in new tab"
          className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <ExternalLinkIcon size={13} />
        </button>

        <button
          type="button"
          onClick={() =>
            void withPicturesInside(rawHtml).then((html) => downloadHtmlDocument(title, html))
          }
          title="Download .html file"
          className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <DownloadIcon size={13} />
        </button>

        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          title={fullscreen ? 'Exit full screen' : 'Full screen'}
          className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          {fullscreen ? <MinimizeIcon size={13} /> : <MaximizeIcon size={13} />}
        </button>
      </div>
    </div>
  );

  const body =
    viewMode === 'preview' ? (
      <div className="flex-1 min-h-0 bg-white">
        <iframe
          srcDoc={linkedHtml}
          sandbox="allow-scripts allow-downloads allow-popups"
          title={title || 'Saved HTML Document'}
          className="w-full h-full border-0 bg-white"
        />
      </div>
    ) : (
      <textarea
        value={rawHtml}
        disabled={readOnly}
        spellCheck={false}
        onChange={(e) => onUpdateRawHtml(e.target.value)}
        className="flex-1 w-full resize-none bg-[#0d0f15] text-zinc-100 font-mono text-xs leading-relaxed p-4 focus:outline-none"
      />
    );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#0f1117]">
        {toolbar}
        {body}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {toolbar}
      {body}
    </div>
  );
}
