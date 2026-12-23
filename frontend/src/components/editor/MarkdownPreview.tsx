import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { splitHighlightSegments } from '../../utils/keywordSearch';
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  InfoIcon,
  LightbulbIcon,
  Link2Icon,
} from '../ui/Icons';

interface MarkdownPreviewProps {
  content: string;
  onToggleTask?: (lineIndex: number) => void;
  onOpenWikiLink?: (title: string) => void;
  highlightQuery?: string;
  className?: string;
}

function renderHighlightedPlainText(
  text: string,
  keyPrefix: string,
  highlightQuery?: string
): ReactNode {
  if (!highlightQuery || !highlightQuery.trim() || !text) return text;
  const segments = splitHighlightSegments(text, highlightQuery);
  if (segments.length === 1 && !segments[0].match) return text;
  return segments.map((seg, idx) =>
    seg.match ? (
      <mark
        key={`${keyPrefix}-hm-${idx}`}
        className="px-0.5 rounded bg-amber-200/90 dark:bg-amber-500/35 text-zinc-900 dark:text-amber-100"
      >
        {seg.text}
      </mark>
    ) : (
      <Fragment key={`${keyPrefix}-ht-${idx}`}>{seg.text}</Fragment>
    )
  );
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('/')
  );
}

function isSafeImageUrl(url: string): boolean {
  if (isSafeUrl(url)) return true;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(
    url.trim()
  );
}

function renderInline(
  text: string,
  keyPrefix: string,
  onOpenWikiLink?: (title: string) => void,
  highlightQuery?: string
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex =
    /(`[^`\n]+`|\[\[[^\]\n]+\]\]|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        renderHighlightedPlainText(
          text.slice(lastIndex, match.index),
          `${keyPrefix}-p-${tokenIdx}`,
          highlightQuery
        )
      );
    }

    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="inline-code">
          {renderHighlightedPlainText(token.slice(1, -1), `${key}-c`, highlightQuery)}
        </code>
      );
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const target = token.slice(2, -2).trim();
      nodes.push(
        <button
          key={key}
          type="button"
          onClick={() => onOpenWikiLink?.(target)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[0.9em] font-medium transition-colors align-baseline"
        >
          <Link2Icon size={11} />
          <span>{renderHighlightedPlainText(target, `${key}-w`, highlightQuery)}</span>
        </button>
      );
    } else if (token.startsWith('![')) {
      const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(token);
      if (imgMatch && isSafeImageUrl(imgMatch[2])) {
        nodes.push(
          <img
            key={key}
            src={imgMatch[2]}
            alt={imgMatch[1]}
            className="max-w-full rounded-lg border border-zinc-200 dark:border-zinc-800 my-2"
          />
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
          >
            {renderInline(linkMatch[1], `${key}-lbl`, onOpenWikiLink, highlightQuery)}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-zinc-900 dark:text-zinc-50">
          {renderInline(token.slice(2, -2), `${key}-b`, onOpenWikiLink, highlightQuery)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="line-through text-zinc-400 dark:text-zinc-500">
          {renderInline(token.slice(2, -2), `${key}-s`, onOpenWikiLink, highlightQuery)}
        </del>
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), `${key}-i`, onOpenWikiLink, highlightQuery)}
        </em>
      );
    } else {
      nodes.push(renderHighlightedPlainText(token, `${key}-t`, highlightQuery));
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(
      renderHighlightedPlainText(
        text.slice(lastIndex),
        `${keyPrefix}-tail`,
        highlightQuery
      )
    );
  }

  return nodes;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-3 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-zinc-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900 border-b border-zinc-800 text-[11px] font-mono text-zinc-400">
        <span>{language || 'plain'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 hover:text-zinc-100 transition-colors"
        >
          {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function ToggleBlock({
  title,
  body,
  onToggleTask,
  onOpenWikiLink,
  highlightQuery,
}: {
  title: string;
  body: string;
  onToggleTask?: (subLineIndex: number) => void;
  onOpenWikiLink?: (title: string) => void;
  highlightQuery?: string;
}) {
  const [open, setOpen] = useState(true);

  return (
    <div className="my-3 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#141720] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 transition-colors"
      >
        {open ? (
          <ChevronDownIcon size={14} className="text-zinc-500 shrink-0" />
        ) : (
          <ChevronRightIcon size={14} className="text-zinc-500 shrink-0" />
        )}
        <span>{renderHighlightedPlainText(title || 'Toggle details', 'tg-t', highlightQuery)}</span>
      </button>
      {open && (
        <div className="px-4 py-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-white/70 dark:bg-[#0f1117]/60">
          {body.trim() ? (
            <MarkdownPreview
              content={body}
              onToggleTask={onToggleTask}
              onOpenWikiLink={onOpenWikiLink}
              highlightQuery={highlightQuery}
            />
          ) : (
            <p className="text-xs text-zinc-400 italic m-0">Empty toggle block</p>
          )}
        </div>
      )}
    </div>
  );
}

type CalloutKind = 'info' | 'note' | 'tip' | 'warning' | 'important';

function CalloutBlock({
  kind,
  title,
  lines,
  blockKey,
  onOpenWikiLink,
  highlightQuery,
}: {
  kind: CalloutKind;
  title: string;
  lines: string[];
  blockKey: string;
  onOpenWikiLink?: (title: string) => void;
  highlightQuery?: string;
}) {
  const styles: Record<
    CalloutKind,
    { wrap: string; title: string; icon: ReactNode; defaultTitle: string }
  > = {
    info: {
      wrap: 'border-sky-200/90 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25',
      title: 'text-sky-800 dark:text-sky-300',
      icon: <InfoIcon size={14} />,
      defaultTitle: 'Info',
    },
    note: {
      wrap: 'border-indigo-200/90 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/25',
      title: 'text-indigo-800 dark:text-indigo-300',
      icon: <InfoIcon size={14} />,
      defaultTitle: 'Note',
    },
    tip: {
      wrap: 'border-emerald-200/90 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25',
      title: 'text-emerald-800 dark:text-emerald-300',
      icon: <LightbulbIcon size={14} />,
      defaultTitle: 'Tip',
    },
    warning: {
      wrap: 'border-amber-200/90 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25',
      title: 'text-amber-800 dark:text-amber-300',
      icon: <AlertTriangleIcon size={14} />,
      defaultTitle: 'Warning',
    },
    important: {
      wrap: 'border-rose-200/90 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/25',
      title: 'text-rose-800 dark:text-rose-300',
      icon: <AlertTriangleIcon size={14} />,
      defaultTitle: 'Important',
    },
  };

  const cfg = styles[kind];

  return (
    <div className={`my-3 rounded-xl border px-3.5 py-2.5 ${cfg.wrap}`}>
      <div className={`flex items-center gap-1.5 text-xs font-semibold mb-1 ${cfg.title}`}>
        {cfg.icon}
        <span>{renderHighlightedPlainText(title || cfg.defaultTitle, `${blockKey}-t`, highlightQuery)}</span>
      </div>
      {lines.length > 0 && (
        <div className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed space-y-1">
          {lines.map((line, idx) => (
            <div key={idx}>{renderInline(line, `${blockKey}-${idx}`, onOpenWikiLink, highlightQuery)}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export default function MarkdownPreview({
  content,
  onToggleTask,
  onOpenWikiLink,
  highlightQuery,
  className = '',
}: MarkdownPreviewProps) {
  if (!content.trim()) {
    return (
      <div className={`text-sm text-zinc-400 dark:text-zinc-500 italic ${className}`}>
        Nothing written yet. Type <code className="inline-code">/</code> in Write mode to insert headings, toggles, callouts, or tables...
      </div>
    );
  }

  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Collapsible :::toggle Title ... :::
    const toggleMatch = /^:::toggle(?:\s+(.*))?$/.exec(line.trim());
    if (toggleMatch) {
      const toggleTitle = (toggleMatch[1] || 'Toggle details').trim();
      const bodyStart = i + 1;
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        bodyLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim() === ':::') {
        i++;
      }
      blocks.push(
        <ToggleBlock
          key={`toggle-${bodyStart}`}
          title={toggleTitle}
          body={bodyLines.join('\n')}
          onToggleTask={
            onToggleTask ? (subIdx) => onToggleTask(bodyStart + subIdx) : undefined
          }
          onOpenWikiLink={onOpenWikiLink}
          highlightQuery={highlightQuery}
        />
      );
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```(\w*)/.exec(line.trim());
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <CodeBlock key={`code-${i}`} language={lang} code={codeLines.join('\n')} />
      );
      continue;
    }

    // Empty line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const key = `h-${i}`;
      if (level === 1) blocks.push(<h1 key={key}>{renderInline(text, key, onOpenWikiLink, highlightQuery)}</h1>);
      else if (level === 2) blocks.push(<h2 key={key}>{renderInline(text, key, onOpenWikiLink, highlightQuery)}</h2>);
      else if (level === 3) blocks.push(<h3 key={key}>{renderInline(text, key, onOpenWikiLink, highlightQuery)}</h3>);
      else blocks.push(<h4 key={key}>{renderInline(text, key, onOpenWikiLink, highlightQuery)}</h4>);
      i++;
      continue;
    }

    // GFM Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx}>{renderInline(h, `th-${i}-${hIdx}`, onOpenWikiLink, highlightQuery)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx}>
                      {renderInline(row[cIdx] ?? '', `td-${i}-${rIdx}-${cIdx}`, onOpenWikiLink, highlightQuery)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote or Callout (> [!info] / > [!tip] / > [!warning] / > [!note] / > [!important])
    if (line.trimStart().startsWith('>')) {
      const quoteStart = i;
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }

      const calloutMatch = /^\[!(info|note|tip|warning|important)\]\s*(.*)$/i.exec(
        quoteLines[0]?.trim() || ''
      );

      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase() as CalloutKind;
        const customTitle = calloutMatch[2].trim();
        blocks.push(
          <CalloutBlock
            key={`callout-${quoteStart}`}
            kind={kind}
            title={customTitle}
            lines={quoteLines.slice(1)}
            blockKey={`callout-${quoteStart}`}
            onOpenWikiLink={onOpenWikiLink}
            highlightQuery={highlightQuery}
          />
        );
      } else {
        blocks.push(
          <blockquote key={`bq-${quoteStart}`}>
            {quoteLines.map((ql, idx) => (
              <Fragment key={idx}>
                {idx > 0 && <br />}
                {renderInline(ql, `bq-${quoteStart}-${idx}`, onOpenWikiLink, highlightQuery)}
              </Fragment>
            ))}
          </blockquote>
        );
      }
      continue;
    }

    // Task list & unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const listStart = i;
      const items: { lineIndex: number; isTask: boolean; checked: boolean; text: string }[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const current = lines[i];
        const taskMatch = /^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/.exec(current);
        if (taskMatch) {
          items.push({
            lineIndex: i,
            isTask: true,
            checked: taskMatch[1].toLowerCase() === 'x',
            text: taskMatch[2],
          });
        } else {
          items.push({
            lineIndex: i,
            isTask: false,
            checked: false,
            text: current.replace(/^\s*[-*+]\s+/, ''),
          });
        }
        i++;
      }

      const hasTasks = items.some((item) => item.isTask);
      if (hasTasks) {
        blocks.push(
          <ul key={`ul-${listStart}`} className="!list-none !pl-1 space-y-1.5 my-2">
            {items.map((item) =>
              item.isTask ? (
                <li key={item.lineIndex} className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => onToggleTask?.(item.lineIndex)}
                    disabled={!onToggleTask}
                    className="mt-1 h-4 w-4 rounded border-zinc-300 dark:border-zinc-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600"
                  />
                  <span
                    className={
                      item.checked
                        ? 'line-through text-zinc-400 dark:text-zinc-500'
                        : 'text-zinc-800 dark:text-zinc-200'
                    }
                  >
                    {renderInline(item.text, `task-${item.lineIndex}`, onOpenWikiLink, highlightQuery)}
                  </span>
                </li>
              ) : (
                <li key={item.lineIndex} className="flex items-start gap-2 pl-1">
                  <span className="text-zinc-400">•</span>
                  <span>{renderInline(item.text, `li-${item.lineIndex}`, onOpenWikiLink, highlightQuery)}</span>
                </li>
              )
            )}
          </ul>
        );
      } else {
        blocks.push(
          <ul key={`ul-${listStart}`}>
            {items.map((item) => (
              <li key={item.lineIndex}>
                {renderInline(item.text, `li-${item.lineIndex}`, onOpenWikiLink, highlightQuery)}
              </li>
            ))}
          </ul>
        );
      }
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const listStart = i;
      const items: { lineIndex: number; text: string }[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push({
          lineIndex: i,
          text: lines[i].replace(/^\s*\d+\.\s+/, ''),
        });
        i++;
      }
      blocks.push(
        <ol key={`ol-${listStart}`}>
          {items.map((item) => (
            <li key={item.lineIndex}>
              {renderInline(item.text, `oli-${item.lineIndex}`, onOpenWikiLink, highlightQuery)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    const paraStart = i;
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^:::toggle/.test(lines[i].trim()) &&
      !/^```/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]) &&
      !lines[i].trimStart().startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${paraStart}`}>
          {paraLines.map((pl, idx) => (
            <Fragment key={idx}>
              {idx > 0 && <br />}
              {renderInline(pl, `p-${paraStart}-${idx}`, onOpenWikiLink, highlightQuery)}
            </Fragment>
          ))}
        </p>
      );
    } else {
      i++;
    }
  }

  return <div className={`md-prose break-words ${className}`}>{blocks}</div>;
}
