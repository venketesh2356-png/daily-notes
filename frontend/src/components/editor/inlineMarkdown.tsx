import { Fragment } from 'react';
import type { ReactNode } from 'react';
import { splitHighlightSegments } from '../../utils/keywordSearch';
import { Link2Icon } from '../ui/Icons';

export function renderHighlightedPlainText(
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

export function isSafeImageUrl(url: string): boolean {
  if (isSafeUrl(url)) return true;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(
    url.trim()
  );
}

// "2 * 3 * 4" is not italic, so the text must touch the first star.
const INLINE_MARKUP =
  /(`[^`\n]+`|\[\[[^\]\n]+\]\]|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*(?!\s)[^*\n]*[^\s*]\*|_[^_\n]+_)/;

export function hasInlineMarkup(text: string): boolean {
  return INLINE_MARKUP.test(text);
}

export function renderInline(
  text: string,
  keyPrefix: string,
  onOpenWikiLink?: (title: string) => void,
  highlightQuery?: string
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = new RegExp(INLINE_MARKUP, 'g')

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

    const insideWord =
      token.startsWith('_') &&
      (/\w/.test(text[match.index - 1] ?? '') ||
        /\w/.test(text[match.index + token.length] ?? ''));

    if (insideWord) {
      // A name such as my_file_name.
      nodes.push(renderHighlightedPlainText(token, `${key}-u`, highlightQuery));
    } else if (token.startsWith('`') && token.endsWith('`')) {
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
