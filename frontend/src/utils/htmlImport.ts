export const HTML_DOC_MARKER = '<!--DAILY_NOTES_HTML_DOCUMENT-->';
export const CHUNKED_CONTENT_PREFIX = '<!--DAILY_NOTES_CHUNKED:';
// Matches MAX_FREE_FILE_SIZE_BYTES in the worker; used until the account's own limit loads.
export const DEFAULT_MAX_HTML_BYTES = 2 * 1024 * 1024;

export function isHtmlDocument(content: string): boolean {
  return content.startsWith(HTML_DOC_MARKER);
}

export function isChunkedContent(content: string): boolean {
  return content.includes(CHUNKED_CONTENT_PREFIX);
}

export function wrapHtmlDocument(rawHtml: string): string {
  if (isHtmlDocument(rawHtml)) return rawHtml;
  return `${HTML_DOC_MARKER}\n${rawHtml}`;
}

export function extractRawHtml(content: string): string {
  if (!isHtmlDocument(content)) return content;
  return content.slice(HTML_DOC_MARKER.length).replace(/^\r?\n/, '');
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function extractHtmlTitle(rawHtml: string, filename: string): string {
  const fallback =
    filename.replace(/\.(html?|HTML?)$/, '').trim() || 'Imported HTML';
  try {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const titleText = doc.querySelector('title')?.textContent?.trim();
    if (titleText) return titleText.slice(0, 180);
    const h1Text = doc.querySelector('h1')?.textContent?.trim();
    if (h1Text) return h1Text.slice(0, 180);
  } catch {
    // ignore parser errors
  }
  return fallback.slice(0, 180);
}

export function htmlToPlainSnippet(rawHtml: string, maxLen = 180): string {
  try {
    const cleaned = rawHtml.replace(/<!--DAILY_NOTES_CHUNKED:[^>]+-->\s*/g, '');
    const doc = new DOMParser().parseFromString(cleaned, 'text/html');
    doc
      .querySelectorAll('script, style, noscript, svg, template')
      .forEach((el) => el.remove());
    const text = (doc.body?.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) return 'HTML Document';
    return text.length > maxLen ? `${text.slice(0, maxLen)}...` : text;
  } catch {
    return 'HTML Document';
  }
}

function inlineNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\s+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg') {
    return '';
  }
  if (tag === 'br') return '\n';
  if (tag === 'code' && el.parentElement?.tagName.toLowerCase() !== 'pre') {
    return `\`${(el.textContent || '').trim()}\``;
  }
  if (tag === 'strong' || tag === 'b') {
    const inner = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('').trim();
    return inner ? `**${inner}**` : '';
  }
  if (tag === 'em' || tag === 'i') {
    const inner = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('').trim();
    return inner ? `*${inner}*` : '';
  }
  if (tag === 'del' || tag === 's') {
    const inner = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('').trim();
    return inner ? `~~${inner}~~` : '';
  }
  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    const label = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('').trim();
    if (href && /^(https?:|mailto:|\/)/i.test(href)) {
      return `[${label || href}](${href})`;
    }
    return label;
  }
  if (tag === 'img') {
    const src = el.getAttribute('src') || '';
    const alt = el.getAttribute('alt') || 'image';
    if (src && /^(https?:|data:image\/|\/)/i.test(src)) {
      return `![${alt}](${src})`;
    }
    return '';
  }

  return Array.from(el.childNodes).map(inlineNodeToMarkdown).join('');
}

function blockNodeToMarkdown(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) out.push(text, '');
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (
    tag === 'script' ||
    tag === 'style' ||
    tag === 'noscript' ||
    tag === 'svg' ||
    tag === 'head' ||
    tag === 'template'
  ) {
    return;
  }

  if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
    const level = tag === 'h1' ? '#' : tag === 'h2' ? '##' : '###';
    const text = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('').trim();
    if (text) out.push(`${level} ${text}`, '');
    return;
  }

  if (tag === 'hr') {
    out.push('---', '');
    return;
  }

  if (tag === 'pre') {
    const code = (el.textContent || '').replace(/\n+$/, '');
    out.push('```', code, '```', '');
    return;
  }

  if (tag === 'blockquote') {
    const text = Array.from(el.childNodes)
      .map(inlineNodeToMarkdown)
      .join('')
      .trim();
    if (text) {
      for (const line of text.split(/\r?\n/)) {
        out.push(`> ${line}`);
      }
      out.push('');
    }
    return;
  }

  if (tag === 'ul' || tag === 'ol') {
    const items = Array.from(el.children).filter(
      (c) => c.tagName.toLowerCase() === 'li'
    );
    items.forEach((li, idx) => {
      const checkbox = li.querySelector('input[type="checkbox"]') as
        | HTMLInputElement
        | null;
      const text = Array.from(li.childNodes)
        .filter((n) => n !== checkbox)
        .map(inlineNodeToMarkdown)
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text && !checkbox) return;
      if (checkbox) {
        out.push(`- [${checkbox.checked ? 'x' : ' '}] ${text}`);
      } else if (tag === 'ol') {
        out.push(`${idx + 1}. ${text}`);
      } else {
        out.push(`- ${text}`);
      }
    });
    if (items.length > 0) out.push('');
    return;
  }

  if (tag === 'table') {
    const rows = Array.from(el.querySelectorAll('tr'));
    if (rows.length === 0) return;
    rows.forEach((tr, rIdx) => {
      const cells = Array.from(tr.querySelectorAll('th, td')).map((c) =>
        (c.textContent || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
      );
      if (cells.length === 0) return;
      out.push(`| ${cells.join(' | ')} |`);
      if (rIdx === 0) {
        out.push(`| ${cells.map(() => '---').join(' | ')} |`);
      }
    });
    out.push('');
    return;
  }

  if (tag === 'img') {
    const md = inlineNodeToMarkdown(el).trim();
    if (md) out.push(md, '');
    return;
  }

  if (tag === 'p') {
    const text = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('').trim();
    if (text) out.push(text, '');
    return;
  }

  // Container tags (div, section, article, main, header, footer, etc.)
  const hasBlockChildren = Array.from(el.children).some((c) =>
    [
      'div',
      'section',
      'article',
      'main',
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'ul',
      'ol',
      'pre',
      'blockquote',
      'table',
      'hr',
    ].includes(c.tagName.toLowerCase())
  );

  if (hasBlockChildren) {
    for (const child of Array.from(el.childNodes)) {
      blockNodeToMarkdown(child, out);
    }
  } else {
    const text = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('').trim();
    if (text) out.push(text, '');
  }
}

export function htmlToMarkdown(rawHtml: string): string {
  try {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const out: string[] = [];
    if (doc.body) {
      for (const child of Array.from(doc.body.childNodes)) {
        blockNodeToMarkdown(child, out);
      }
    }
    const result = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return result || htmlToPlainSnippet(rawHtml, 2000);
  } catch {
    return htmlToPlainSnippet(rawHtml, 2000);
  }
}

export function downloadHtmlDocument(title: string, rawHtml: string): void {
  const blob = new Blob([rawHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName =
    (title || 'document')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'document';
  a.href = url;
  a.download = `${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// A blob: page runs as this app's origin, so opening untrusted HTML directly would
// let its scripts read the login token. The sandboxed frame gives it its own origin.
export function buildSandboxedPage(rawHtml: string): string {
  const srcdoc = rawHtml.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Saved HTML</title>
<style>html,body{margin:0;height:100%}iframe{display:block;width:100%;height:100%;border:0;background:#fff}</style>
</head>
<body><iframe sandbox="allow-scripts allow-downloads allow-popups" srcdoc="${srcdoc}"></iframe></body>
</html>`;
}

export function openHtmlInNewTab(rawHtml: string): void {
  const blob = new Blob([buildSandboxedPage(rawHtml)], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
