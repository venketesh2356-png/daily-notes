import type { ReactNode } from 'react';
import {
  AlertTriangleIcon,
  CheckSquareIcon,
  ChevronRightIcon,
  CodeIcon,
  HeadingIcon,
  InfoIcon,
  LightbulbIcon,
  Link2Icon,
  MinusIcon,
  TableIcon,
} from '../ui/Icons';

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  keywords: string;
  snippet: string;
  icon: ReactNode;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'h1',
    label: 'Heading 1',
    description: 'Large section title',
    keywords: 'h1 title heading',
    snippet: '# ',
    icon: <HeadingIcon size={14} />,
  },
  {
    id: 'h2',
    label: 'Heading 2',
    description: 'Medium section header',
    keywords: 'h2 heading subtitle',
    snippet: '## ',
    icon: <HeadingIcon size={14} />,
  },
  {
    id: 'h3',
    label: 'Heading 3',
    description: 'Small sub-heading',
    keywords: 'h3 heading',
    snippet: '### ',
    icon: <HeadingIcon size={14} />,
  },
  {
    id: 'toggle',
    label: 'Collapsible Toggle',
    description: 'Expandable toggle section',
    keywords: 'toggle collapse accordion details',
    snippet: ':::toggle Toggle Title\nInside details...\n:::\n',
    icon: <ChevronRightIcon size={14} />,
  },
  {
    id: 'callout-info',
    label: 'Info Callout',
    description: 'Highlighted info box',
    keywords: 'callout info note box',
    snippet: '> [!info] Key Note\n> Write important context here.\n',
    icon: <InfoIcon size={14} />,
  },
  {
    id: 'callout-tip',
    label: 'Tip Callout',
    description: 'Green helpful tip banner',
    keywords: 'callout tip idea pro',
    snippet: '> [!tip] Pro Tip\n> Add a useful takeaway here.\n',
    icon: <LightbulbIcon size={14} />,
  },
  {
    id: 'callout-warn',
    label: 'Warning Callout',
    description: 'Amber caution alert box',
    keywords: 'callout warning alert caution',
    snippet: '> [!warning] Watch Out\n> Highlight a risk or blocker here.\n',
    icon: <AlertTriangleIcon size={14} />,
  },
  {
    id: 'task',
    label: 'Task Checkbox',
    description: 'Interactive to-do checkbox',
    keywords: 'todo task checkbox check',
    snippet: '- [ ] ',
    icon: <CheckSquareIcon size={14} />,
  },
  {
    id: 'table',
    label: 'Table',
    description: '2-column markdown table',
    keywords: 'table grid matrix',
    snippet: '| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |\n',
    icon: <TableIcon size={14} />,
  },
  {
    id: 'code',
    label: 'Code Block',
    description: 'Syntax-fenced code snippet',
    keywords: 'code snippet pre',
    snippet: '```ts\n// code here\n```\n',
    icon: <CodeIcon size={14} />,
  },
  {
    id: 'wiki',
    label: 'Wiki-Link',
    description: 'Link to another note [[Title]]',
    keywords: 'wiki link backlink note reference',
    snippet: '[[Note Title]]',
    icon: <Link2Icon size={14} />,
  },
  {
    id: 'divider',
    label: 'Divider',
    description: 'Horizontal rule',
    keywords: 'hr divider line separator',
    snippet: '---\n',
    icon: <MinusIcon size={14} />,
  },
];

export function filterSlashCommands(query: string): SlashCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter(
    (c) =>
      c.label.toLowerCase().includes(q) ||
      c.keywords.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q)
  );
}
