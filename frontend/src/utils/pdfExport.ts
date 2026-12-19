import type {
  AccentColor,
  ChecklistItem,
  EditorFont,
  EditorFontSize,
  EditorLineHeight,
} from '../types';
import { extractRawHtml } from './htmlImport';

export interface PdfExportOptions {
  title: string;
  icon?: string | null;
  content: string;
  folderName?: string | null;
  noteDate?: string;
  tags?: string[];
  checklistItems?: ChecklistItem[];
  font: EditorFont;
  fontSize: EditorFontSize;
  lineHeight: EditorLineHeight;
  accentColor: AccentColor;
  isHtmlDoc?: boolean;
}

const ACCENT_HEX: Record<AccentColor, { main: string; soft: string; border: string }> = {
  indigo: { main: '#4f46e5', soft: '#eef2ff', border: '#c7d2fe' },
  violet: { main: '#7c3aed', soft: '#f5f3ff', border: '#ddd6fe' },
  sky: { main: '#0284c7', soft: '#f0f9ff', border: '#bae6fd' },
  emerald: { main: '#059669', soft: '#ecfdf5', border: '#a7f3d0' },
  amber: { main: '#d97706', soft: '#fffbeb', border: '#fde68a' },
  rose: { main: '#e11d48', soft: '#fff1f2', border: '#fecdd3' },
};

const FONT_STACK: Record<EditorFont, string> = {
  sans: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', Cambria, serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

const FONT_PX: Record<EditorFontSize, string> = {
  sm: '12.5px',
  base: '14px',
  lg: '16px',
};

const LINE_HEIGHT_VAL: Record<EditorLineHeight, string> = {
  compact: '1.45',
  relaxed: '1.7',
  airy: '2.0',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHref(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('/')
  );
}

function isSafeImgSrc(url: string): boolean {
  if (isSafeHref(url)) return true;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(url.trim());
}

function renderInline(raw: string): string {
  const tokens: string[] = [];
  const stash = (html: string) => {
    const id = `@@DN_TOK_${tokens.length}_END@@`;
    tokens.push(html);
    return id;
  };

  // Work on escaped input so raw user HTML can never execute
  let s = escapeHtml(raw);

  // Inline code first
  s = s.replace(/`([^`\n]+)`/g, (_m, code: string) =>
    stash(`<code class="inline-code">${code}</code>`)
  );

  // Images
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt: string, url: string) => {
    const unescaped = url.replace(/&amp;/g, '&');
    if (!isSafeImgSrc(unescaped)) return `${alt}`;
    return stash(`<img src="${escapeHtml(unescaped)}" alt="${alt}" />`);
  });

  // Links
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    const unescaped = url.replace(/&amp;/g, '&');
    if (!isSafeHref(unescaped)) return label;
    return stash(`<a href="${escapeHtml(unescaped)}">${label}</a>`);
  });

  // Wiki-links
  s = s.replace(/\[\[([^\]\n]+)\]\]/g, (_m, target: string) =>
    stash(`<span class="wikilink">${target.trim()}</span>`)
  );

  // Bold, italic, strikethrough
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');

  // Restore stashed tokens
  return s.replace(/@@DN_TOK_(\d+)_END@@/g, (_m, idx: string) => tokens[Number(idx)] ?? '');
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function markdownToPrintHtml(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const langBadge = lang
        ? `<div class="code-lang">${escapeHtml(lang)}</div>`
        : '';
      out.push(
        `<div class="code-block">${langBadge}<pre><code>${escapeHtml(
          codeLines.join('\n')
        )}</code></pre></div>`
      );
      continue;
    }

    // Collapsible toggle / callout block (:::toggle Title ... :::)
    const toggleMatch = /^:::(?:toggle|callout)(?:\s+(.*))?$/i.exec(trimmed);
    if (toggleMatch) {
      const heading = toggleMatch[1]?.trim() || 'Details';
      const innerLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== ':::') {
        innerLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      out.push(
        `<div class="callout"><div class="callout-title">${renderInline(
          heading
        )}</div>${markdownToPrintHtml(innerLines.join('\n'))}</div>`
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr />');
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      out.push(`<h${level}>${renderInline(headingMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers
        .map((h) => `<th>${renderInline(h)}</th>`)
        .join('')}</tr></thead>`;
      const tbody = rows.length
        ? `<tbody>${rows
            .map(
              (r) =>
                `<tr>${headers
                  .map((_, ci) => `<td>${renderInline(r[ci] ?? '')}</td>`)
                  .join('')}</tr>`
            )
            .join('')}</tbody>`
        : '';
      out.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${markdownToPrintHtml(quoteLines.join('\n'))}</blockquote>`);
      continue;
    }

    // Task / Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      let isTaskList = false;
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^[-*+]\s+/, '');
        const taskMatch = /^\[( |x|X)\]\s+(.*)$/.exec(itemText);
        if (taskMatch) {
          isTaskList = true;
          const checked = taskMatch[1].toLowerCase() === 'x';
          items.push(
            `<li class="task-item"><span class="task-box${
              checked ? ' checked' : ''
            }">${checked ? '&#10003;' : ''}</span><span class="${
              checked ? 'done-text' : ''
            }">${renderInline(taskMatch[2])}</span></li>`
          );
        } else {
          items.push(`<li>${renderInline(itemText)}</li>`);
        }
        i += 1;
      }
      out.push(`<ul${isTaskList ? ' class="task-list"' : ''}>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push(`<li>${renderInline(itemText)}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s+|```|:::|>|[-*+]\s+|\d+\.\s+|-{3,}$|\*{3,}$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${paraLines.map((l) => renderInline(l)).join('<br />')}</p>`);
  }

  return out.join('\n');
}

function buildPrintableHtml(opts: PdfExportOptions): string {
  const accent = ACCENT_HEX[opts.accentColor] ?? ACCENT_HEX.indigo;
  const fontFamily = FONT_STACK[opts.font] ?? FONT_STACK.sans;
  const fontSize = FONT_PX[opts.fontSize] ?? FONT_PX.base;
  const lineHeight = LINE_HEIGHT_VAL[opts.lineHeight] ?? LINE_HEIGHT_VAL.relaxed;
  const dateLabel = opts.noteDate
    ? new Date(opts.noteDate).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const exportedLabel = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const metaParts: string[] = [];
  if (opts.folderName) {
    metaParts.push(`<span class="meta-item">${escapeHtml(opts.folderName)}</span>`);
  }
  if (dateLabel) {
    metaParts.push(`<span class="meta-item">${escapeHtml(dateLabel)}</span>`);
  }

  const tagPills =
    opts.tags && opts.tags.length > 0
      ? `<div class="tags">${opts.tags
          .map((t) => `<span class="tag">#${escapeHtml(t)}</span>`)
          .join('')}</div>`
      : '';

  const checklistHtml =
    opts.checklistItems && opts.checklistItems.length > 0
      ? `<section class="checklist-section">
          <h3>Checklist</h3>
          <ul class="task-list">
            ${opts.checklistItems
              .map(
                (item) =>
                  `<li class="task-item"><span class="task-box${
                    item.completed ? ' checked' : ''
                  }">${item.completed ? '&#10003;' : ''}</span><span class="${
                    item.completed ? 'done-text' : ''
                  }">${escapeHtml(item.text)}</span></li>`
              )
              .join('')}
          </ul>
        </section>`
      : '';

  const bodyHtml = opts.content.trim()
    ? markdownToPrintHtml(opts.content)
    : '<p class="empty">This note has no body content.</p>';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(opts.title || 'Untitled Note')}</title>
  <style>
    @page {
      size: A4;
      margin: 18mm 16mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #18181b;
      font-family: ${fontFamily};
      font-size: ${fontSize};
      line-height: ${lineHeight};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-header {
      padding-bottom: 14px;
      margin-bottom: 20px;
      border-bottom: 2px solid ${accent.main};
    }
    .doc-title {
      margin: 0;
      font-size: 1.9em;
      font-weight: 700;
      line-height: 1.2;
      color: #09090b;
      letter-spacing: -0.02em;
    }
    .meta {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 0.82em;
      color: #52525b;
    }
    .tags {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: ${accent.soft};
      color: ${accent.main};
      border: 1px solid ${accent.border};
      font-size: 0.78em;
      font-weight: 600;
    }
    h1, h2, h3, h4 {
      color: #09090b;
      break-after: avoid;
      page-break-after: avoid;
    }
    h1 {
      font-size: 1.5em;
      margin: 1.2em 0 0.45em;
      padding-bottom: 4px;
      border-bottom: 1px solid #e4e4e7;
    }
    h2 {
      font-size: 1.25em;
      margin: 1.1em 0 0.4em;
      color: ${accent.main};
    }
    h3 {
      font-size: 1.05em;
      margin: 0.95em 0 0.35em;
    }
    h4 {
      font-size: 0.9em;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #52525b;
      margin: 0.85em 0 0.3em;
    }
    p { margin: 0.55em 0; }
    ul, ol { margin: 0.55em 0; padding-left: 1.4em; }
    li { margin: 0.25em 0; }
    ul.task-list { list-style: none; padding-left: 0; }
    li.task-item { display: flex; align-items: flex-start; gap: 8px; margin: 0.35em 0; }
    .task-box {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      margin-top: 3px;
      border-radius: 3px;
      border: 1.5px solid #a1a1aa;
      font-size: 10px;
      line-height: 1;
      flex-shrink: 0;
    }
    .task-box.checked {
      background: ${accent.main};
      border-color: ${accent.main};
      color: #ffffff;
    }
    .done-text {
      color: #71717a;
      text-decoration: line-through;
    }
    blockquote {
      margin: 0.8em 0;
      padding: 8px 14px;
      border-left: 3px solid ${accent.main};
      background: ${accent.soft};
      color: #3f3f46;
      border-radius: 0 6px 6px 0;
      break-inside: avoid;
    }
    blockquote p:first-child { margin-top: 0; }
    blockquote p:last-child { margin-bottom: 0; }
    .callout {
      margin: 0.8em 0;
      padding: 10px 14px;
      border: 1px solid ${accent.border};
      border-left: 3px solid ${accent.main};
      background: #fafafa;
      border-radius: 6px;
      break-inside: avoid;
    }
    .callout-title {
      font-weight: 700;
      font-size: 0.92em;
      margin-bottom: 4px;
      color: ${accent.main};
    }
    .code-block {
      margin: 0.85em 0;
      border: 1px solid #e4e4e7;
      border-radius: 6px;
      background: #f4f4f5;
      overflow: hidden;
      break-inside: avoid;
    }
    .code-lang {
      padding: 3px 10px;
      font-size: 0.72em;
      font-weight: 600;
      text-transform: uppercase;
      color: #52525b;
      background: #e4e4e7;
      letter-spacing: 0.04em;
    }
    pre {
      margin: 0;
      padding: 10px 12px;
      font-family: ${FONT_STACK.mono};
      font-size: 0.84em;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    }
    code.inline-code {
      font-family: ${FONT_STACK.mono};
      font-size: 0.86em;
      padding: 1px 5px;
      border-radius: 4px;
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      color: #be123c;
    }
    .wikilink {
      padding: 1px 5px;
      border-radius: 4px;
      background: ${accent.soft};
      color: ${accent.main};
      border: 1px solid ${accent.border};
      font-size: 0.92em;
      font-weight: 500;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0.9em 0;
      font-size: 0.88em;
      break-inside: avoid;
    }
    th, td {
      padding: 7px 10px;
      border: 1px solid #d4d4d8;
      text-align: left;
    }
    th {
      background: ${accent.soft};
      color: #09090b;
      font-weight: 600;
    }
    img {
      max-width: 100%;
      height: auto;
      border-radius: 6px;
      margin: 8px 0;
      break-inside: avoid;
    }
    hr {
      border: none;
      border-top: 1px solid #e4e4e7;
      margin: 1.2em 0;
    }
    a {
      color: ${accent.main};
      text-decoration: underline;
    }
    .checklist-section {
      margin-top: 24px;
      padding-top: 14px;
      border-top: 1px solid #e4e4e7;
      break-inside: avoid;
    }
    .empty { color: #71717a; font-style: italic; }
    .doc-footer {
      margin-top: 32px;
      padding-top: 10px;
      border-top: 1px solid #e4e4e7;
      display: flex;
      justify-content: space-between;
      font-size: 0.75em;
      color: #71717a;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <h1 class="doc-title">${opts.icon ? `${escapeHtml(opts.icon)} ` : ''}${escapeHtml(
      opts.title || 'Untitled Note'
    )}</h1>
    ${metaParts.length ? `<div class="meta">${metaParts.join(' &bull; ')}</div>` : ''}
    ${tagPills}
  </header>
  <main>
    ${bodyHtml}
    ${checklistHtml}
  </main>
  <footer class="doc-footer">
    <span>Daily Notes OS</span>
    <span>Exported ${escapeHtml(exportedLabel)}</span>
  </footer>
</body>
</html>`;
}

export function exportNoteToPdf(options: PdfExportOptions): void {
  const html = options.isHtmlDoc
    ? extractRawHtml(options.content)
    : buildPrintableHtml(options);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    try {
      win.focus();
      win.print();
    } finally {
      window.setTimeout(cleanup, 2500);
    }
  };

  if (doc.readyState === 'complete') {
    window.setTimeout(triggerPrint, 220);
  } else {
    iframe.onload = () => window.setTimeout(triggerPrint, 220);
    window.setTimeout(triggerPrint, 900);
  }
}
