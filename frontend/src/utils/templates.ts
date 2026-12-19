import type { ChecklistItem, Note } from '../types';
import { extractRawHtml, htmlToPlainSnippet, isHtmlDocument } from './htmlImport';
import { isEncryptedContent } from './noteCrypto';

export type TemplateCategory = 'Core' | 'Work' | 'Study' | 'Personal' | 'Finance';

export interface NoteTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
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
      category: 'Core',
      description: 'Start fresh with a clean visual page',
      icon: '📝',
      title: 'Untitled Note',
      content: '',
      checklistItems: [],
    },
    {
      id: 'daily-journal',
      name: 'Daily Journal',
      category: 'Core',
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
      id: 'weekly-review',
      name: 'Weekly Review',
      category: 'Core',
      description: 'Wins, lessons, unfinished tasks & next week plan',
      icon: '🗓️',
      title: `Weekly Review — ${todayLabel}`,
      content: `## Highlights & Wins
- 

## What Worked vs What Didn't
| Worked Well | Needs Improvement |
| --- | --- |
|  |  |

## Key Lessons Learned
> What one habit or change would make next week 2x smoother?

## Top 3 Priorities for Next Week
1. 
2. 
3. 
`,
      checklistItems: [
        { text: 'Review completed Kanban tasks', completed: false },
        { text: 'Check Money & Subscriptions renewals', completed: false },
        { text: 'Clean up Inbox & unfiled notes', completed: false },
      ],
    },
    {
      id: 'meeting',
      name: 'Meeting Notes',
      category: 'Work',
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
      category: 'Work',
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
    {
      id: 'one-on-one',
      name: '1-on-1 Check-In',
      category: 'Work',
      description: 'Updates, feedback, blockers, and career growth',
      icon: '💬',
      title: `1-on-1 Notes — ${todayLabel}`,
      content: `## Check-In & Energy
- How are things going this week?

## Agenda Topics
- 
- 

## Blockers & Support Needed
- 

## Feedback & Growth Goals
- 

## Action Items
- [ ] Follow up on agreed commitments
`,
      checklistItems: [
        { text: 'Share agenda 24h before meeting', completed: false },
        { text: 'Log follow-ups for next check-in', completed: false },
      ],
    },
    {
      id: 'decision-matrix',
      name: 'Decision Matrix',
      category: 'Work',
      description: 'Compare options objectively with pros, cons & risks',
      icon: '⚖️',
      title: 'Decision Record',
      content: `## Decision Needed
Describe the choice to make and the deadline.

## Options Comparison
| Option | Pros | Cons | Cost / Effort |
| --- | --- | --- | --- |
| Option A |  |  |  |
| Option B |  |  |  |

## Recommendation & Rationale
> Chosen option and why it wins.

## Reversibility & Risks
- **Can we undo this easily?** Yes / No
- **Key risk to watch:** 
`,
      checklistItems: [
        { text: 'Collect input from key stakeholders', completed: false },
        { text: 'Document final choice & revisit date', completed: false },
      ],
    },
    {
      id: 'cornell-study',
      name: 'Cornell Study Notes',
      category: 'Study',
      description: 'Structured lecture/exam notes with recall cues',
      icon: '🎓',
      title: 'Study Notes — Topic',
      content: `## Topic & Source
- **Subject / Course:** 
- **Date:** ${todayLabel}

## Key Cues & Questions
- Question 1?
- Question 2?

## Detailed Notes
- Concept A — 
- Concept B — 

## 3-Sentence Summary
> Explain the entire concept in your own words as if teaching a beginner.
`,
      checklistItems: [
        { text: 'Highlight top 5 exam-worthy points', completed: false },
        { text: 'Review summary within 48 hours', completed: false },
      ],
    },
    {
      id: 'book-summary',
      name: 'Book & Video Summary',
      category: 'Study',
      description: 'Key takeaways, favorite quotes & actionable ideas',
      icon: '📚',
      title: 'Summary — Title',
      content: `## Metadata
- **Author / Creator:** 
- **Rating:** ⭐⭐⭐⭐⭐
- **Category:** 

## Top 3 Takeaways
1. 
2. 
3. 

## Memorable Quotes
> Paste your favorite quote here.

## How I Will Apply This
- 
`,
      checklistItems: [
        { text: 'Pick 1 action to apply this week', completed: false },
      ],
    },
    {
      id: 'travel-planner',
      name: 'Travel & Trip Planner',
      category: 'Personal',
      description: 'Itinerary, bookings, budget, and packing list',
      icon: '✈️',
      title: 'Trip Plan — Destination',
      content: `## Trip Overview
- **Destination:** 
- **Dates:** 
- **Budget:** 

## Bookings
| Item | Provider / Ref | Check-in / Time |
| --- | --- | --- |
| Flights / Train |  |  |
| Stay |  |  |

## Day-by-Day Itinerary
- **Day 1:** 
- **Day 2:** 
- **Day 3:** 
`,
      checklistItems: [
        { text: 'Book transport & accommodation', completed: false },
        { text: 'Pack chargers, meds & ID documents', completed: false },
        { text: 'Download offline maps & tickets to Cloud Files', completed: false },
      ],
    },
    {
      id: 'goal-tracker',
      name: '90-Day Goal Tracker',
      category: 'Personal',
      description: 'Break one big quarterly goal into weekly milestones',
      icon: '🎯',
      title: '90-Day Goal Plan',
      content: `## The Goal
Describe the specific, measurable outcome for the next 90 days.

## Why It Matters
- 

## Milestones
| Phase | Target | Deadline | Status |
| --- | --- | --- | --- |
| Month 1 | Foundation & setup |  | ⏳ |
| Month 2 | Momentum & consistency |  | ⏳ |
| Month 3 | Finish strong & review |  | ⏳ |

## Weekly Habit Anchor
- Daily minimum action: 
`,
      checklistItems: [
        { text: 'Define exact success metric', completed: false },
        { text: 'Schedule weekly progress check-in', completed: false },
      ],
    },
    {
      id: 'client-brief',
      name: 'Client Brief & Invoice Memo',
      category: 'Finance',
      description: 'Scope, deliverables, payment milestones & terms',
      icon: '💼',
      title: 'Client Brief — Project',
      content: `## Client Details
- **Client / Company:** 
- **Contact:** 
- **Project Start:** ${todayLabel}

## Deliverables & Pricing
| Deliverable | Timeline | Fee |
| --- | --- | --- |
| Phase 1: Discovery |  |  |
| Phase 2: Execution |  |  |

## Payment Terms
- 50% advance, 50% on final delivery.
- Log incoming payment in **Money & Bills** once received.
`,
      checklistItems: [
        { text: 'Confirm written scope approval', completed: false },
        { text: 'Upload signed PDF to Cloud Files', completed: false },
        { text: 'Record advance invoice in Money & Bills', completed: false },
      ],
    },
  ];
}

export function stripMarkdown(markdown: string): string {
  if (!markdown) return '';
  if (isEncryptedContent(markdown)) {
    return 'Encrypted note — unlock with passphrase to view';
  }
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
  if (isEncryptedContent(content)) {
    return { words: 0, chars: 0, readingMinutes: 0 };
  }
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
