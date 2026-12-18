import type { ChecklistItem, Note } from '../types';
import { extractRawHtml, htmlToPlainSnippet, isHtmlDocument } from './htmlImport';

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  title: string;
  content: string;
  checklistItems: ChecklistItem[];
}

function getFormattedToday(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getNoteTemplates(): NoteTemplate[] {
  const todayLabel = getFormattedToday();
  return [
    {
      id: 'blank',
      name: 'Blank Note',
      description: 'Start fresh with a clean markdown page',
      icon: '📝',
      title: 'Untitled Note',
      content: '',
      checklistItems: [],
    },
    {
      id: 'daily-journal',
      name: 'Daily Journal',
      description: 'Intentions, focus blocks, and reflection',
      icon: '☀️',
      title: `Daily Note — ${todayLabel}`,
      content: `## Morning Intentions
- What is the **#1 outcome** that makes today a win?
- 

## Focus & Log
> Capture key decisions, links, and progress throughout the day.

- 

## End-of-Day Reflection
- **Wins:** 
- **Blockers / Carry-over:** 
`,
      checklistItems: [
        { text: 'Review calendar & top 3 priorities', completed: false },
        { text: 'Deep work block (90 mins)', completed: false },
        { text: 'Clear inbox & wrap up notes', completed: false },
      ],
    },
    {
      id: 'meeting',
      name: 'Meeting Notes',
      description: 'Agenda, discussion summary, and action items',
      icon: '🤝',
      title: `Meeting Notes — ${todayLabel}`,
      content: `## Details
- **Attendees:** 
- **Goal:** 

## Agenda
1. 
2. 

## Discussion & Decisions
- 

## Next Steps
- [ ] Share summary with team
`,
      checklistItems: [
        { text: 'Send meeting recap', completed: false },
        { text: 'Assign owners and due dates', completed: false },
      ],
    },
    {
      id: 'project-spec',
      name: 'Project Spec',
      description: 'Problem statement, scope, and milestones',
      icon: '🚀',
      title: 'Project Specification',
      content: `## Overview
Summarize the problem, motivation, and expected impact.

## Goals & Non-Goals
| Category | Details |
| --- | --- |
| In Scope |  |
| Out of Scope |  |

## Architecture & Notes
\`\`\`
Add system diagram, API contract, or key snippets here
\`\`\`

## Open Questions
- [ ] Confirm timeline and dependencies
`,
      checklistItems: [
        { text: 'Finalize requirements & scope', completed: false },
        { text: 'Draft technical implementation plan', completed: false },
        { text: 'Review with stakeholders', completed: false },
      ],
    },
  ];
}

export function stripMarkdown(markdown: string): string {
  if (!markdown) return '';
  if (isHtmlDocument(markdown)) {
    return htmlToPlainSnippet(extractRawHtml(markdown));
  }
  return markdown
    .replace(/```[\s\S]*?```/g, ' [code] ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[*_~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getWordStats(content: string): {
  words: number;
  chars: number;
  readingMinutes: number;
} {
  const source = isHtmlDocument(content)
    ? htmlToPlainSnippet(extractRawHtml(content), 100_000)
    : content;
  const trimmed = source.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = source.length;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, chars, readingMinutes };
}

export function exportNoteAsMarkdown(note: Note): void {
  const lines: string[] = [];
  lines.push(`# ${note.icon ? `${note.icon} ` : ''}${note.title}`);
  lines.push('');

  const metaParts: string[] = [];
  metaParts.push(`Date: ${new Date(note.noteDate).toISOString().slice(0, 10)}`);
  if (note.folder) metaParts.push(`Folder: ${note.folder.name}`);
  if (note.tags.length > 0) {
    metaParts.push(`Tags: ${note.tags.map((nt) => `#${nt.tag.name}`).join(', ')}`);
  }
  lines.push(`> ${metaParts.join(' | ')}`);
  lines.push('');

  if (note.content) {
    lines.push(note.content);
    lines.push('');
  }

  if (note.checklistItems.length > 0) {
    lines.push('## Checklist');
    for (const item of note.checklistItems) {
      lines.push(`- [${item.completed ? 'x' : ' '}] ${item.text}`);
    }
    lines.push('');
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (note.title || 'note')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'note';
  a.href = url;
  a.download = `${safeName}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = Date.now();
  const diffSec = Math.floor((now - date.getTime()) / 1000);

  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function toLocalDateInputValue(dateString: string): string {
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
