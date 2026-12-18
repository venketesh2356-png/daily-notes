export type BlockType =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet'
  | 'numbered'
  | 'todo'
  | 'toggle'
  | 'callout'
  | 'quote'
  | 'code'
  | 'image'
  | 'divider';

export type CalloutVariant = 'info' | 'tip' | 'warning';

export interface EditorBlock {
  id: string;
  type: BlockType;
  text: string;
  checked?: boolean;
  body?: string;
  open?: boolean;
  variant?: CalloutVariant;
  language?: string;
  url?: string;
}

let blockCounter = 0;

function nextBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  blockCounter += 1;
  return `blk_${Date.now()}_${blockCounter}`;
}

export function createBlock(
  type: BlockType,
  overrides: Partial<EditorBlock> = {}
): EditorBlock {
  const base: EditorBlock = {
    id: nextBlockId(),
    type,
    text: '',
  };

  if (type === 'todo') {
    base.checked = false;
  } else if (type === 'toggle') {
    base.text = 'Toggle Section';
    base.body = '';
    base.open = true;
  } else if (type === 'callout') {
    base.variant = 'info';
    base.text = 'Key Note';
    base.body = '';
  } else if (type === 'code') {
    base.language = 'ts';
  } else if (type === 'image') {
    base.url = '';
    base.text = '';
  }

  return { ...base, ...overrides };
}

export function markdownToBlocks(markdown: string): EditorBlock[] {
  if (!markdown || !markdown.trim()) {
    return [createBlock('paragraph')];
  }

  const lines = markdown.split(/\r?\n/);
  const blocks: EditorBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Collapsible toggle block: :::toggle Title ... :::
    const toggleMatch = /^:::toggle(?:\s+(.*))?$/.exec(line.trim());
    if (toggleMatch) {
      const title = (toggleMatch[1] || 'Toggle Section').trim();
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
        createBlock('toggle', {
          text: title,
          body: bodyLines.join('\n').trim(),
          open: true,
        })
      );
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```(\w*)/.exec(line.trim());
    if (fenceMatch) {
      const language = fenceMatch[1] || 'plain';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push(
        createBlock('code', {
          language,
          text: codeLines.join('\n'),
        })
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Divider
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(createBlock('divider'));
      i++;
      continue;
    }

    // Headings
    const h1Match = /^#\s+(.+)$/.exec(line);
    if (h1Match) {
      blocks.push(createBlock('h1', { text: h1Match[1] }));
      i++;
      continue;
    }
    const h2Match = /^##\s+(.+)$/.exec(line);
    if (h2Match) {
      blocks.push(createBlock('h2', { text: h2Match[1] }));
      i++;
      continue;
    }
    const h3Match = /^###+\s+(.+)$/.exec(line);
    if (h3Match) {
      blocks.push(createBlock('h3', { text: h3Match[1] }));
      i++;
      continue;
    }

    // Standalone image line ![alt](url)
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line.trim());
    if (imgMatch) {
      blocks.push(
        createBlock('image', {
          text: imgMatch[1],
          url: imgMatch[2],
        })
      );
      i++;
      continue;
    }

    // Callout or Quote (> ...)
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const calloutMatch = /^\[!(info|note|tip|warning|important)\]\s*(.*)$/i.exec(
        quoteLines[0]?.trim() || ''
      );
      if (calloutMatch) {
        const rawKind = calloutMatch[1].toLowerCase();
        const variant: CalloutVariant =
          rawKind === 'tip'
            ? 'tip'
            : rawKind === 'warning' || rawKind === 'important'
            ? 'warning'
            : 'info';
        blocks.push(
          createBlock('callout', {
            variant,
            text: calloutMatch[2].trim() || (variant === 'tip' ? 'Tip' : variant === 'warning' ? 'Warning' : 'Info'),
            body: quoteLines.slice(1).join('\n').trim(),
          })
        );
      } else {
        blocks.push(
          createBlock('quote', {
            text: quoteLines.join('\n'),
          })
        );
      }
      continue;
    }

    // Todo checkbox (- [ ] or - [x])
    const todoMatch = /^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/.exec(line);
    if (todoMatch) {
      blocks.push(
        createBlock('todo', {
          checked: todoMatch[1].toLowerCase() === 'x',
          text: todoMatch[2],
        })
      );
      i++;
      continue;
    }

    // Bullet list
    const bulletMatch = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      blocks.push(createBlock('bullet', { text: bulletMatch[1] }));
      i++;
      continue;
    }

    // Numbered list
    const numMatch = /^\s*\d+\.\s+(.*)$/.exec(line);
    if (numMatch) {
      blocks.push(createBlock('numbered', { text: numMatch[1] }));
      i++;
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^:::toggle/.test(lines[i].trim()) &&
      !/^```/.test(lines[i].trim()) &&
      !/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]) &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !/^!\[([^\]]*)\]\(([^)]+)\)\s*$/.test(lines[i].trim()) &&
      !lines[i].trimStart().startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push(createBlock('paragraph', { text: paraLines.join('\n') }));
    } else {
      i++;
    }
  }

  return blocks.length > 0 ? blocks : [createBlock('paragraph')];
}

export function blocksToMarkdown(blocks: EditorBlock[]): string {
  const out: string[] = [];
  let numberedCounter = 0;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];

    if (b.type === 'numbered') {
      numberedCounter += 1;
      out.push(`${numberedCounter}. ${b.text}`);
      if (blocks[i + 1]?.type !== 'numbered') {
        out.push('');
        numberedCounter = 0;
      }
      continue;
    } else {
      numberedCounter = 0;
    }

    switch (b.type) {
      case 'h1':
        out.push(`# ${b.text}`, '');
        break;
      case 'h2':
        out.push(`## ${b.text}`, '');
        break;
      case 'h3':
        out.push(`### ${b.text}`, '');
        break;
      case 'bullet':
        out.push(`- ${b.text}`);
        if (blocks[i + 1]?.type !== 'bullet') out.push('');
        break;
      case 'todo':
        out.push(`- [${b.checked ? 'x' : ' '}] ${b.text}`);
        if (blocks[i + 1]?.type !== 'todo') out.push('');
        break;
      case 'toggle': {
        const body = (b.body || '').trim();
        out.push(`:::toggle ${b.text || 'Toggle Section'}`);
        if (body) out.push(body);
        out.push(':::', '');
        break;
      }
      case 'callout': {
        const variant = b.variant || 'info';
        const title = b.text || 'Note';
        out.push(`> [!${variant}] ${title}`);
        const bodyLines = (b.body || '').split(/\r?\n/);
        for (const bl of bodyLines) {
          out.push(`> ${bl}`);
        }
        out.push('');
        break;
      }
      case 'quote': {
        const qLines = b.text.split(/\r?\n/);
        for (const ql of qLines) {
          out.push(`> ${ql}`);
        }
        out.push('');
        break;
      }
      case 'code': {
        const lang = (b.language || '').trim();
        out.push(`\`\`\`${lang}`, b.text, '```', '');
        break;
      }
      case 'image':
        if (b.url && b.url.trim()) {
          out.push(`![${b.text || 'image'}](${b.url.trim()})`, '');
        }
        break;
      case 'divider':
        out.push('---', '');
        break;
      case 'paragraph':
      default:
        out.push(b.text, '');
        break;
    }
  }

  return out.join('\n').replace(/\n+$/g, '');
}
