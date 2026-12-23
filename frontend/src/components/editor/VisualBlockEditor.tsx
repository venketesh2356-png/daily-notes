import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import toast from 'react-hot-toast';
import {
  blocksToMarkdown,
  createBlock,
  markdownToBlocks,
  type BlockType,
  type CalloutVariant,
  type EditorBlock,
} from '../../utils/blocks';
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CodeIcon,
  CopyIcon,
  GripVerticalIcon,
  HeadingIcon,
  ImageIcon,
  InfoIcon,
  LightbulbIcon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  PlusIcon,
  QuoteIcon,
  TableIcon,
  TrashIcon,
  TypeIcon,
  UploadIcon,
  XIcon,
} from '../ui/Icons';
import { FileImage } from '../ui/FileLinks';
import FormattedField from './FormattedField';

interface VisualBlockOption {
  id: string;
  type: BlockType;
  label: string;
  description: string;
  variant?: CalloutVariant;
  icon: ReactNode;
}

const VISUAL_BLOCK_OPTIONS: VisualBlockOption[] = [
  {
    id: 'paragraph',
    type: 'paragraph',
    label: 'Text',
    description: 'Plain paragraph block',
    icon: <TypeIcon size={14} />,
  },
  {
    id: 'h1',
    type: 'h1',
    label: 'Heading 1',
    description: 'Large section title',
    icon: <HeadingIcon size={14} />,
  },
  {
    id: 'h2',
    type: 'h2',
    label: 'Heading 2',
    description: 'Medium section header',
    icon: <HeadingIcon size={14} />,
  },
  {
    id: 'h3',
    type: 'h3',
    label: 'Heading 3',
    description: 'Small sub-heading',
    icon: <HeadingIcon size={14} />,
  },
  {
    id: 'todo',
    type: 'todo',
    label: 'To-Do Checkbox',
    description: 'Interactive task item',
    icon: <CheckSquareIcon size={14} />,
  },
  {
    id: 'bullet',
    type: 'bullet',
    label: 'Bulleted List',
    description: 'Simple bullet point',
    icon: <ListIcon size={14} />,
  },
  {
    id: 'numbered',
    type: 'numbered',
    label: 'Numbered List',
    description: 'Auto-numbered item',
    icon: <ListOrderedIcon size={14} />,
  },
  {
    id: 'toggle',
    type: 'toggle',
    label: 'Toggle List',
    description: 'Collapsible details section',
    icon: <ChevronRightIcon size={14} />,
  },
  {
    id: 'callout-info',
    type: 'callout',
    variant: 'info',
    label: 'Info Callout',
    description: 'Blue highlighted note',
    icon: <InfoIcon size={14} />,
  },
  {
    id: 'callout-tip',
    type: 'callout',
    variant: 'tip',
    label: 'Tip Callout',
    description: 'Green helpful tip',
    icon: <LightbulbIcon size={14} />,
  },
  {
    id: 'callout-warning',
    type: 'callout',
    variant: 'warning',
    label: 'Warning Callout',
    description: 'Amber caution banner',
    icon: <AlertTriangleIcon size={14} />,
  },
  {
    id: 'quote',
    type: 'quote',
    label: 'Quote',
    description: 'Highlighted quotation',
    icon: <QuoteIcon size={14} />,
  },
  {
    id: 'code',
    type: 'code',
    label: 'Code Snippet',
    description: 'Monospace code block',
    icon: <CodeIcon size={14} />,
  },
  {
    id: 'image',
    type: 'image',
    label: 'Image',
    description: 'Upload or paste image URL',
    icon: <ImageIcon size={14} />,
  },
  {
    id: 'table',
    type: 'table',
    label: 'Table',
    description: 'Editable visual spreadsheet grid',
    icon: <TableIcon size={14} />,
  },
  {
    id: 'divider',
    type: 'divider',
    label: 'Divider',
    description: 'Horizontal line',
    icon: <MinusIcon size={14} />,
  },
];

function syncTextareaHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

function normalizeTableData(block: EditorBlock) {
  const headers =
    block.tableHeaders && block.tableHeaders.length > 0
      ? block.tableHeaders
      : ['Column 1', 'Column 2', 'Column 3'];
  const rows =
    block.tableRows && block.tableRows.length > 0
      ? block.tableRows
      : [Array(headers.length).fill('') as string[]];
  return { headers, rows };
}

interface VisualTableBlockProps {
  block: EditorBlock;
  readOnly: boolean;
  spellCheck: boolean;
  onUpdateHeader: (block: EditorBlock, colIdx: number, value: string) => void;
  onUpdateCell: (
    block: EditorBlock,
    rowIdx: number,
    colIdx: number,
    value: string
  ) => void;
  onAddRow: (block: EditorBlock) => void;
  onRemoveRow: (block: EditorBlock, rowIdx: number) => void;
  onAddColumn: (block: EditorBlock) => void;
  onRemoveColumn: (block: EditorBlock, colIdx: number) => void;
  onOpenWikiLink?: (title: string) => void;
}

function VisualTableBlock({
  block,
  readOnly,
  spellCheck,
  onUpdateHeader,
  onUpdateCell,
  onAddRow,
  onRemoveRow,
  onAddColumn,
  onRemoveColumn,
  onOpenWikiLink,
}: VisualTableBlockProps) {
  const { headers, rows } = normalizeTableData(block);
  return (
    <div className="my-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13151d] overflow-hidden shadow-xs">
      <div className="px-3 py-1.5 bg-zinc-50 dark:bg-[#171a24] border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-zinc-500 dark:text-zinc-400">
          <TableIcon size={12} className="text-indigo-500" />
          <span>
            Table · {rows.length} {rows.length === 1 ? 'row' : 'rows'} ×{' '}
            {headers.length} {headers.length === 1 ? 'col' : 'cols'}
          </span>
        </span>
        {!readOnly && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAddRow(block)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] hover:border-indigo-400 text-zinc-700 dark:text-zinc-200 font-medium"
            >
              <PlusIcon size={10} />
              Row
            </button>
            <button
              type="button"
              onClick={() => onAddColumn(block)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] hover:border-indigo-400 text-zinc-700 dark:text-zinc-200 font-medium"
            >
              <PlusIcon size={10} />
              Column
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-zinc-50/70 dark:bg-[#151822]">
              {headers.map((h, cIdx) => (
                <th
                  key={cIdx}
                  className="relative group/col border-b border-r last:border-r-0 border-zinc-200 dark:border-zinc-800 p-0 min-w-[120px]"
                >
                  <FormattedField onOpenWikiLink={onOpenWikiLink}>
                    <input
                      type="text"
                      value={h}
                      disabled={readOnly}
                      spellCheck={spellCheck}
                      placeholder={`Column ${cIdx + 1}`}
                      onChange={(e) => onUpdateHeader(block, cIdx, e.target.value)}
                      className="w-full bg-transparent px-3 py-2 pr-7 font-semibold text-left text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:bg-indigo-50/50 dark:focus:bg-indigo-950/30"
                    />
                  </FormattedField>
                  {!readOnly && headers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveColumn(block, cIdx)}
                      title="Remove column"
                      className="opacity-0 touch:opacity-100 group-hover/col:opacity-100 focus:opacity-100 absolute right-1 top-1/2 -translate-y-1/2 p-0.5 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-opacity"
                    >
                      <XIcon size={11} />
                    </button>
                  )}
                </th>
              ))}
              {!readOnly && (
                <th className="w-7 border-b border-zinc-200 dark:border-zinc-800 p-0" />
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="group/row border-b last:border-b-0 border-zinc-200/80 dark:border-zinc-800/80"
              >
                {headers.map((_, cIdx) => (
                  <td
                    key={cIdx}
                    className="border-r last:border-r-0 border-zinc-200/80 dark:border-zinc-800/80 p-0"
                  >
                    <FormattedField onOpenWikiLink={onOpenWikiLink}>
                      <input
                        type="text"
                        value={row[cIdx] ?? ''}
                        disabled={readOnly}
                        spellCheck={spellCheck}
                        placeholder="…"
                        onChange={(e) =>
                          onUpdateCell(block, rIdx, cIdx, e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (
                            e.key === 'Enter' &&
                            !e.shiftKey &&
                            rIdx === rows.length - 1
                          ) {
                            e.preventDefault();
                            onAddRow(block);
                          }
                        }}
                        className="w-full bg-transparent px-3 py-2 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-300 dark:placeholder:text-zinc-600 focus:outline-none focus:bg-indigo-50/40 dark:focus:bg-indigo-950/25"
                      />
                    </FormattedField>
                  </td>
                ))}
                {!readOnly && (
                  <td className="w-7 text-center p-0">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveRow(block, rIdx)}
                        title="Remove row"
                        className="opacity-0 touch:opacity-100 group-hover/row:opacity-100 focus:opacity-100 p-1 rounded text-zinc-400 hover:text-rose-500 transition-opacity"
                      >
                        <XIcon size={11} />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!readOnly && (
        <button
          type="button"
          onClick={() => onAddRow(block)}
          className="w-full py-1.5 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-[#151822]/60 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors flex items-center justify-center gap-1"
        >
          <PlusIcon size={11} />
          Add row
        </button>
      )}
    </div>
  );
}

interface VisualBlockEditorProps {
  initialMarkdown: string;
  readOnly?: boolean;
  spellCheck?: boolean;
  fontClass: string;
  sizeClass: string;
  widthClass: string;
  onChangeMarkdown: (markdown: string) => void;
  onUploadImage?: (file: File) => Promise<string>;
  onManualSave?: () => void;
  onOpenWikiLink?: (title: string) => void;
}

export default function VisualBlockEditor({
  initialMarkdown,
  readOnly = false,
  spellCheck = true,
  fontClass,
  sizeClass,
  widthClass,
  onChangeMarkdown,
  onUploadImage,
  onManualSave,
  onOpenWikiLink,
}: VisualBlockEditorProps) {
  const [blocks, setBlocks] = useState<EditorBlock[]>(() =>
    markdownToBlocks(initialMarkdown)
  );
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [slashState, setSlashState] = useState<{
    blockId: string;
    query: string;
    index: number;
  } | null>(null);
  const [insertMenuBlockId, setInsertMenuBlockId] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [uploadingBlockId, setUploadingBlockId] = useState<string | null>(null);
  const [imageDraftUrls, setImageDraftUrls] = useState<Record<string, string>>({});
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: 'before' | 'after';
  } | null>(null);

  const inputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const blocksRef = useRef<EditorBlock[]>(blocks);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const commitBlocks = (next: EditorBlock[]) => {
    const safe = next.length > 0 ? next : [createBlock('paragraph')];
    blocksRef.current = safe;
    setBlocks(safe);
    onChangeMarkdown(blocksToMarkdown(safe));
  };

  const commitBlocksFrom = (updater: (prev: EditorBlock[]) => EditorBlock[]) => {
    const next = updater(blocksRef.current);
    commitBlocks(next);
  };

  const focusBlock = (id: string, toEnd = true) => {
    window.requestAnimationFrame(() => {
      const el = inputRefs.current[id];
      if (!el) return;
      el.focus();
      if (toEnd) {
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    });
  };

  const updateBlock = (id: string, patch: Partial<EditorBlock>) => {
    commitBlocksFrom((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  const insertBlockAfter = (
    afterId: string | null,
    type: BlockType,
    overrides: Partial<EditorBlock> = {}
  ) => {
    const created = createBlock(type, overrides);
    if (!afterId) {
      commitBlocks([...blocks, created]);
    } else {
      const idx = blocks.findIndex((b) => b.id === afterId);
      const next = [...blocks];
      next.splice(idx + 1, 0, created);
      commitBlocks(next);
    }
    setInsertMenuBlockId(null);
    setSlashState(null);
    if (type !== 'divider' && type !== 'image' && type !== 'table') {
      focusBlock(created.id);
    }
    return created;
  };

  const transformBlock = (id: string, opt: VisualBlockOption) => {
    const next = blocks.map((b) => {
      if (b.id !== id) return b;
      return createBlock(opt.type, {
        id: b.id,
        text:
          opt.type === 'toggle'
            ? 'Toggle Section'
            : opt.type === 'callout'
            ? opt.label.replace(' Callout', '')
            : '',
        ...(opt.variant ? { variant: opt.variant } : {}),
      });
    });
    commitBlocks(next);
    setSlashState(null);
    if (opt.type !== 'divider' && opt.type !== 'image' && opt.type !== 'table') {
      focusBlock(id);
    }
  };

  const deleteBlock = (id: string) => {
    const idx = blocks.findIndex((b) => b.id === id);
    if (idx === -1) return;
    if (blocks.length === 1) {
      const reset = [createBlock('paragraph')];
      commitBlocks(reset);
      focusBlock(reset[0].id);
      return;
    }
    const prevBlock = blocks[idx - 1] || blocks[idx + 1];
    commitBlocks(blocks.filter((b) => b.id !== id));
    if (
      prevBlock &&
      prevBlock.type !== 'divider' &&
      prevBlock.type !== 'image' &&
      prevBlock.type !== 'table'
    ) {
      focusBlock(prevBlock.id);
    }
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    const idx = blocks.findIndex((b) => b.id === id);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    commitBlocks(next);
  };

  const reorderBlock = (
    sourceId: string,
    targetId: string,
    position: 'before' | 'after'
  ) => {
    if (sourceId === targetId) return;
    commitBlocksFrom((prev) => {
      const fromIdx = prev.findIndex((b) => b.id === sourceId);
      const targetIdxRaw = prev.findIndex((b) => b.id === targetId);
      if (fromIdx === -1 || targetIdxRaw === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      const targetIdx = next.findIndex((b) => b.id === targetId);
      if (targetIdx === -1) return prev;
      const insertAt = position === 'before' ? targetIdx : targetIdx + 1;
      next.splice(insertAt, 0, moved);
      return next;
    });
  };

  const updateTableHeader = (block: EditorBlock, colIdx: number, value: string) => {
    const { headers, rows } = normalizeTableData(block);
    const nextHeaders = headers.map((h, i) => (i === colIdx ? value : h));
    updateBlock(block.id, { tableHeaders: nextHeaders, tableRows: rows });
  };

  const updateTableCell = (
    block: EditorBlock,
    rowIdx: number,
    colIdx: number,
    value: string
  ) => {
    const { headers, rows } = normalizeTableData(block);
    const nextRows = rows.map((r, rI) =>
      rI === rowIdx
        ? Array.from({ length: headers.length }, (_, cI) =>
            cI === colIdx ? value : (r[cI] ?? '')
          )
        : r
    );
    updateBlock(block.id, { tableHeaders: headers, tableRows: nextRows });
  };

  const addTableRow = (block: EditorBlock) => {
    const { headers, rows } = normalizeTableData(block);
    updateBlock(block.id, {
      tableHeaders: headers,
      tableRows: [...rows, Array(headers.length).fill('') as string[]],
    });
  };

  const removeTableRow = (block: EditorBlock, rowIdx: number) => {
    const { headers, rows } = normalizeTableData(block);
    if (rows.length <= 1) return;
    updateBlock(block.id, {
      tableHeaders: headers,
      tableRows: rows.filter((_, i) => i !== rowIdx),
    });
  };

  const addTableColumn = (block: EditorBlock) => {
    const { headers, rows } = normalizeTableData(block);
    const nextHeaders = [...headers, `Column ${headers.length + 1}`];
    const nextRows = rows.map((r) => [...r, '']);
    updateBlock(block.id, { tableHeaders: nextHeaders, tableRows: nextRows });
  };

  const removeTableColumn = (block: EditorBlock, colIdx: number) => {
    const { headers, rows } = normalizeTableData(block);
    if (headers.length <= 1) return;
    const nextHeaders = headers.filter((_, i) => i !== colIdx);
    const nextRows = rows.map((r) => r.filter((_, i) => i !== colIdx));
    updateBlock(block.id, { tableHeaders: nextHeaders, tableRows: nextRows });
  };

  const handleMainTextChange = (block: EditorBlock, val: string) => {
    // Auto-convert markdown prefixes typed at the start of a paragraph
    if (block.type === 'paragraph') {
      if (val === '# ') {
        updateBlock(block.id, { type: 'h1', text: '' });
        return;
      }
      if (val === '## ') {
        updateBlock(block.id, { type: 'h2', text: '' });
        return;
      }
      if (val === '### ') {
        updateBlock(block.id, { type: 'h3', text: '' });
        return;
      }
      if (val === '- ' || val === '* ') {
        updateBlock(block.id, { type: 'bullet', text: '' });
        return;
      }
      if (val === '1. ') {
        updateBlock(block.id, { type: 'numbered', text: '' });
        return;
      }
      if (val === '[] ' || val === '[ ] ') {
        updateBlock(block.id, { type: 'todo', text: '', checked: false });
        return;
      }
      if (val === '> ') {
        updateBlock(block.id, { type: 'quote', text: '' });
        return;
      }
      if (val === '---') {
        const idx = blocks.findIndex((b) => b.id === block.id);
        const nextPara = createBlock('paragraph');
        const next = [...blocks];
        next[idx] = createBlock('divider', { id: block.id });
        next.splice(idx + 1, 0, nextPara);
        commitBlocks(next);
        focusBlock(nextPara.id);
        return;
      }

      if (val.startsWith('/') && !val.includes('\n')) {
        setSlashState({ blockId: block.id, query: val.slice(1), index: 0 });
      } else if (slashState?.blockId === block.id) {
        setSlashState(null);
      }
    }

    updateBlock(block.id, { text: val });
  };

  const filteredSlashOptions = slashState
    ? VISUAL_BLOCK_OPTIONS.filter((o) => {
        const q = slashState.query.trim().toLowerCase();
        if (!q) return true;
        return (
          o.label.toLowerCase().includes(q) ||
          o.description.toLowerCase().includes(q) ||
          o.type.toLowerCase().includes(q)
        );
      })
    : [];

  const handleMainKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: EditorBlock
  ) => {
    if (readOnly) return;
    const isMod = e.metaKey || e.ctrlKey;

    if (isMod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onManualSave?.();
      return;
    }

    if (slashState && slashState.blockId === block.id) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashState(null);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashState((s) =>
          s
            ? {
                ...s,
                index: filteredSlashOptions.length
                  ? (s.index + 1) % filteredSlashOptions.length
                  : 0,
              }
            : null
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashState((s) =>
          s
            ? {
                ...s,
                index: filteredSlashOptions.length
                  ? (s.index - 1 + filteredSlashOptions.length) %
                    filteredSlashOptions.length
                  : 0,
              }
            : null
        );
        return;
      }
      if (e.key === 'Enter' && filteredSlashOptions[slashState.index]) {
        e.preventDefault();
        transformBlock(block.id, filteredSlashOptions[slashState.index]);
        return;
      }
    }

    // Enter creates next block cleanly for single-row block types
    if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      block.type !== 'code' &&
      block.type !== 'quote'
    ) {
      e.preventDefault();
      if (
        (block.type === 'bullet' ||
          block.type === 'numbered' ||
          block.type === 'todo') &&
        !block.text.trim()
      ) {
        updateBlock(block.id, { type: 'paragraph', text: '' });
        return;
      }
      const nextType: BlockType =
        block.type === 'bullet' ||
        block.type === 'numbered' ||
        block.type === 'todo'
          ? block.type
          : 'paragraph';
      insertBlockAfter(block.id, nextType);
      return;
    }

    if (e.key === 'Backspace' && block.text === '') {
      if (block.type !== 'paragraph') {
        e.preventDefault();
        updateBlock(block.id, { type: 'paragraph', text: '' });
        return;
      }
      if (blocks.length > 1) {
        e.preventDefault();
        deleteBlock(block.id);
      }
    }
  };

  // Compute sequential numbering for contiguous numbered blocks
  const numberedOrdinals = useMemo(() => {
    const map = new Map<string, number>();
    let count = 0;
    for (const b of blocks) {
      if (b.type === 'numbered') {
        count += 1;
        map.set(b.id, count);
      } else {
        count = 0;
      }
    }
    return map;
  }, [blocks]);

  return (
    <div
      className={`flex-1 overflow-y-auto px-2 sm:px-8 py-6 bg-white dark:bg-[#0f1117] ${fontClass}`}
      onClick={() => {
        if (insertMenuBlockId) setInsertMenuBlockId(null);
      }}
    >
      <div className={`${widthClass} space-y-1.5 pb-16`}>
        {blocks.map((block, idx) => {
          const displayNumber = numberedOrdinals.get(block.id) ?? 1;

          const calloutStyles: Record<
            CalloutVariant,
            { box: string; accent: string; icon: ReactNode; label: string }
          > = {
            info: {
              box: 'border-sky-200/90 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/25',
              accent: 'text-sky-700 dark:text-sky-300',
              icon: <InfoIcon size={15} />,
              label: 'Info',
            },
            tip: {
              box: 'border-emerald-200/90 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25',
              accent: 'text-emerald-700 dark:text-emerald-300',
              icon: <LightbulbIcon size={15} />,
              label: 'Tip',
            },
            warning: {
              box: 'border-amber-200/90 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25',
              accent: 'text-amber-700 dark:text-amber-300',
              icon: <AlertTriangleIcon size={15} />,
              label: 'Warning',
            },
          };

          const cycleVariant = (current?: CalloutVariant): CalloutVariant => {
            if (current === 'info') return 'tip';
            if (current === 'tip') return 'warning';
            return 'info';
          };

          const isDraggingThis = draggedBlockId === block.id;
          const isDropBefore =
            dropTarget?.id === block.id && dropTarget.position === 'before';
          const isDropAfter =
            dropTarget?.id === block.id && dropTarget.position === 'after';

          return (
            <div
              key={block.id}
              data-block-row={block.id}
              onDragOver={(e) => {
                if (readOnly || !draggedBlockId || draggedBlockId === block.id) {
                  return;
                }
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const rect = e.currentTarget.getBoundingClientRect();
                const position: 'before' | 'after' =
                  e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                if (
                  dropTarget?.id !== block.id ||
                  dropTarget.position !== position
                ) {
                  setDropTarget({ id: block.id, position });
                }
              }}
              onDragLeave={(e) => {
                if (
                  dropTarget?.id === block.id &&
                  !e.currentTarget.contains(e.relatedTarget as Node | null)
                ) {
                  setDropTarget(null);
                }
              }}
              onDrop={(e) => {
                if (readOnly || !draggedBlockId) return;
                e.preventDefault();
                const sourceId =
                  draggedBlockId || e.dataTransfer.getData('text/plain');
                if (sourceId && sourceId !== block.id) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position: 'before' | 'after' =
                    dropTarget?.id === block.id
                      ? dropTarget.position
                      : e.clientY < rect.top + rect.height / 2
                        ? 'before'
                        : 'after';
                  reorderBlock(sourceId, block.id, position);
                }
                setDraggedBlockId(null);
                setDropTarget(null);
              }}
              className={`group relative flex items-start gap-1.5 rounded-xl px-1 py-0.5 hover:bg-zinc-50/70 dark:hover:bg-[#141720]/70 transition-all ${
                isDraggingThis ? 'opacity-40 scale-[0.99]' : ''
              }`}
            >
              {isDropBefore && (
                <div className="pointer-events-none absolute left-2 right-2 -top-1 h-0.5 rounded-full bg-indigo-500 shadow-xs z-20" />
              )}
              {isDropAfter && (
                <div className="pointer-events-none absolute left-2 right-2 -bottom-1 h-0.5 rounded-full bg-indigo-500 shadow-xs z-20" />
              )}
              {/* Left Block Gutter */}
              {!readOnly && (
                <div className="opacity-60 sm:opacity-0 sm:touch:opacity-60 sm:group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 pt-1 shrink-0 transition-opacity">
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      setDraggedBlockId(block.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', block.id);
                      const rowEl = e.currentTarget.closest('[data-block-row]');
                      if (rowEl && typeof e.dataTransfer.setDragImage === 'function') {
                        e.dataTransfer.setDragImage(rowEl, 24, 16);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedBlockId(null);
                      setDropTarget(null);
                    }}
                    title="Drag to reorder"
                    aria-label="Drag to reorder block"
                    className="hidden sm:block p-1 rounded text-zinc-400 hover:text-indigo-600 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-grab active:cursor-grabbing"
                  >
                    <GripVerticalIcon size={13} />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInsertMenuBlockId((prev) =>
                          prev === block.id ? null : block.id
                        );
                      }}
                      title="Add block below"
                      className="p-1 rounded text-zinc-400 hover:text-indigo-600 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                    >
                      <PlusIcon size={13} />
                    </button>

                    {insertMenuBlockId === block.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-0 top-full mt-1 w-64 max-h-64 overflow-y-auto z-40 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl p-1.5"
                      >
                        <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Insert Below
                        </div>
                        {VISUAL_BLOCK_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              insertBlockAfter(block.id, opt.type, {
                                ...(opt.variant ? { variant: opt.variant } : {}),
                                ...(opt.type === 'callout'
                                  ? { text: opt.label.replace(' Callout', '') }
                                  : {}),
                              })
                            }
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            <span className="text-zinc-400 shrink-0">{opt.icon}</span>
                            <span className="truncate font-medium">{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => moveBlock(block.id, -1)}
                    disabled={idx === 0}
                    title="Move up"
                    className="hidden sm:inline-flex p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-25"
                  >
                    <ArrowUpIcon size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBlock(block.id, 1)}
                    disabled={idx === blocks.length - 1}
                    title="Move down"
                    className="hidden sm:inline-flex p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-25"
                  >
                    <ArrowDownIcon size={12} />
                  </button>
                  <button
                    type="button"
                    // Keep the block focused, or a phone hides this before the tap counts.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => deleteBlock(block.id)}
                    title="Delete block"
                    className="max-sm:invisible group-hover:visible group-focus-within:visible p-1 rounded text-zinc-400 hover:text-rose-500"
                  >
                    <TrashIcon size={12} />
                  </button>
                </div>
              )}

              {/* Block Content */}
              <div className="flex-1 min-w-0 relative">
                {block.type === 'divider' && (
                  <div className="py-3">
                    <hr className="border-zinc-200 dark:border-zinc-800" />
                  </div>
                )}

                {block.type === 'h1' && (
                  <FormattedField onOpenWikiLink={onOpenWikiLink}>
                    <textarea
                      ref={(el) => {
                        inputRefs.current[block.id] = el;
                        syncTextareaHeight(el);
                      }}
                      rows={1}
                      value={block.text}
                      disabled={readOnly}
                      spellCheck={spellCheck}
                      placeholder="Heading 1"
                      onFocus={() => setFocusedBlockId(block.id)}
                      onChange={(e) => {
                        syncTextareaHeight(e.target);
                        handleMainTextChange(block, e.target.value);
                      }}
                      onKeyDown={(e) => handleMainKeyDown(e, block)}
                      className="w-full resize-none overflow-hidden bg-transparent py-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 placeholder:text-zinc-300 dark:placeholder:text-zinc-600 focus:outline-none"
                    />
                  </FormattedField>
                )}

                {block.type === 'h2' && (
                  <FormattedField onOpenWikiLink={onOpenWikiLink}>
                    <textarea
                      ref={(el) => {
                        inputRefs.current[block.id] = el;
                        syncTextareaHeight(el);
                      }}
                      rows={1}
                      value={block.text}
                      disabled={readOnly}
                      spellCheck={spellCheck}
                      placeholder="Heading 2"
                      onFocus={() => setFocusedBlockId(block.id)}
                      onChange={(e) => {
                        syncTextareaHeight(e.target);
                        handleMainTextChange(block, e.target.value);
                      }}
                      onKeyDown={(e) => handleMainKeyDown(e, block)}
                      className="w-full resize-none overflow-hidden bg-transparent py-1 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-300 dark:placeholder:text-zinc-600 focus:outline-none"
                    />
                  </FormattedField>
                )}

                {block.type === 'h3' && (
                  <FormattedField onOpenWikiLink={onOpenWikiLink}>
                    <textarea
                      ref={(el) => {
                        inputRefs.current[block.id] = el;
                        syncTextareaHeight(el);
                      }}
                      rows={1}
                      value={block.text}
                      disabled={readOnly}
                      spellCheck={spellCheck}
                      placeholder="Heading 3"
                      onFocus={() => setFocusedBlockId(block.id)}
                      onChange={(e) => {
                        syncTextareaHeight(e.target);
                        handleMainTextChange(block, e.target.value);
                      }}
                      onKeyDown={(e) => handleMainKeyDown(e, block)}
                      className="w-full resize-none overflow-hidden bg-transparent py-1 text-base font-semibold text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-300 dark:placeholder:text-zinc-600 focus:outline-none"
                    />
                  </FormattedField>
                )}

                {block.type === 'paragraph' && (
                  <FormattedField onOpenWikiLink={onOpenWikiLink}>
                    <textarea
                      ref={(el) => {
                        inputRefs.current[block.id] = el;
                        syncTextareaHeight(el);
                      }}
                      rows={1}
                      value={block.text}
                      disabled={readOnly}
                      spellCheck={spellCheck}
                      placeholder={
                        focusedBlockId === block.id || blocks.length === 1
                          ? "Type '/' to insert blocks, or start writing..."
                          : ''
                      }
                      onFocus={() => setFocusedBlockId(block.id)}
                      onChange={(e) => {
                        syncTextareaHeight(e.target);
                        handleMainTextChange(block, e.target.value);
                      }}
                      onKeyDown={(e) => handleMainKeyDown(e, block)}
                      className={`w-full resize-none overflow-hidden bg-transparent py-1 leading-relaxed text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none ${sizeClass}`}
                    />
                  </FormattedField>
                )}

                {block.type === 'bullet' && (
                  <div className="flex items-start gap-2.5 py-0.5">
                    <span className="mt-1.5 text-zinc-400 select-none">•</span>
                    <FormattedField onOpenWikiLink={onOpenWikiLink}>
                      <textarea
                        ref={(el) => {
                          inputRefs.current[block.id] = el;
                          syncTextareaHeight(el);
                        }}
                        rows={1}
                        value={block.text}
                        disabled={readOnly}
                        spellCheck={spellCheck}
                        placeholder="List item"
                        onFocus={() => setFocusedBlockId(block.id)}
                        onChange={(e) => {
                          syncTextareaHeight(e.target);
                          handleMainTextChange(block, e.target.value);
                        }}
                        onKeyDown={(e) => handleMainKeyDown(e, block)}
                        className={`flex-1 resize-none overflow-hidden bg-transparent py-0.5 leading-relaxed text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none ${sizeClass}`}
                      />
                    </FormattedField>
                  </div>
                )}

                {block.type === 'numbered' && (
                  <div className="flex items-start gap-2.5 py-0.5">
                    <span className="mt-1 text-xs font-medium text-zinc-400 tabular-nums select-none min-w-[1.25rem]">
                      {displayNumber}.
                    </span>
                    <FormattedField onOpenWikiLink={onOpenWikiLink}>
                      <textarea
                        ref={(el) => {
                          inputRefs.current[block.id] = el;
                          syncTextareaHeight(el);
                        }}
                        rows={1}
                        value={block.text}
                        disabled={readOnly}
                        spellCheck={spellCheck}
                        placeholder="Numbered item"
                        onFocus={() => setFocusedBlockId(block.id)}
                        onChange={(e) => {
                          syncTextareaHeight(e.target);
                          handleMainTextChange(block, e.target.value);
                        }}
                        onKeyDown={(e) => handleMainKeyDown(e, block)}
                        className={`flex-1 resize-none overflow-hidden bg-transparent py-0.5 leading-relaxed text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none ${sizeClass}`}
                      />
                    </FormattedField>
                  </div>
                )}

                {block.type === 'todo' && (
                  <div className="flex items-start gap-2.5 py-0.5">
                    <input
                      type="checkbox"
                      checked={Boolean(block.checked)}
                      disabled={readOnly}
                      onChange={() =>
                        updateBlock(block.id, { checked: !block.checked })
                      }
                      className="mt-1.5 h-4 w-4 rounded border-zinc-300 dark:border-zinc-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600"
                    />
                    <FormattedField onOpenWikiLink={onOpenWikiLink}>
                      <textarea
                        ref={(el) => {
                          inputRefs.current[block.id] = el;
                          syncTextareaHeight(el);
                        }}
                        rows={1}
                        value={block.text}
                        disabled={readOnly}
                        spellCheck={spellCheck}
                        placeholder="To-do item"
                        onFocus={() => setFocusedBlockId(block.id)}
                        onChange={(e) => {
                          syncTextareaHeight(e.target);
                          handleMainTextChange(block, e.target.value);
                        }}
                        onKeyDown={(e) => handleMainKeyDown(e, block)}
                        className={`flex-1 resize-none overflow-hidden bg-transparent py-0.5 leading-relaxed focus:outline-none ${sizeClass} ${
                          block.checked
                            ? 'line-through text-zinc-400 dark:text-zinc-500'
                            : 'text-zinc-800 dark:text-zinc-200'
                        }`}
                      />
                    </FormattedField>
                  </div>
                )}

                {block.type === 'toggle' && (
                  <div className="my-1 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#141720] overflow-hidden">
                    <div className="flex items-center gap-2 px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, { open: !(block.open ?? true) })
                        }
                        className="p-0.5 rounded text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                      >
                        {block.open ?? true ? (
                          <ChevronDownIcon size={15} />
                        ) : (
                          <ChevronRightIcon size={15} />
                        )}
                      </button>
                      <FormattedField onOpenWikiLink={onOpenWikiLink}>
                        <input
                          type="text"
                          value={block.text}
                          disabled={readOnly}
                          placeholder="Toggle title..."
                          onChange={(e) =>
                            updateBlock(block.id, { text: e.target.value })
                          }
                          className="flex-1 bg-transparent text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none"
                        />
                      </FormattedField>
                    </div>
                    {(block.open ?? true) && (
                      <div className="px-4 py-2 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-white/80 dark:bg-[#0f1117]/70">
                        <FormattedField onOpenWikiLink={onOpenWikiLink}>
                          <textarea
                            ref={(el) => syncTextareaHeight(el)}
                            rows={2}
                            value={block.body ?? ''}
                            disabled={readOnly}
                            spellCheck={spellCheck}
                            placeholder="Write details hidden inside this toggle..."
                            onChange={(e) => {
                              syncTextareaHeight(e.target);
                              updateBlock(block.id, { body: e.target.value });
                            }}
                            className="w-full resize-none overflow-hidden bg-transparent text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 placeholder:text-zinc-400 focus:outline-none"
                          />
                        </FormattedField>
                      </div>
                    )}
                  </div>
                )}

                {block.type === 'callout' && (
                  <div
                    className={`my-1 rounded-xl border px-3.5 py-2.5 space-y-1.5 ${
                      calloutStyles[block.variant || 'info'].box
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`flex items-center gap-2 flex-1 min-w-0 ${
                          calloutStyles[block.variant || 'info'].accent
                        }`}
                      >
                        {calloutStyles[block.variant || 'info'].icon}
                        <FormattedField onOpenWikiLink={onOpenWikiLink}>
                          <input
                            type="text"
                            value={block.text}
                            disabled={readOnly}
                            placeholder="Callout title"
                            onChange={(e) =>
                              updateBlock(block.id, { text: e.target.value })
                            }
                            className="flex-1 bg-transparent text-xs font-semibold focus:outline-none"
                          />
                        </FormattedField>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(block.id, {
                              variant: cycleVariant(block.variant),
                            })
                          }
                          className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/70 dark:bg-black/25 text-zinc-600 dark:text-zinc-300 hover:opacity-80"
                        >
                          {calloutStyles[block.variant || 'info'].label}
                        </button>
                      )}
                    </div>
                    <FormattedField onOpenWikiLink={onOpenWikiLink}>
                      <textarea
                        ref={(el) => syncTextareaHeight(el)}
                        rows={1}
                        value={block.body ?? ''}
                        disabled={readOnly}
                        spellCheck={spellCheck}
                        placeholder="Write highlighted note content..."
                        onChange={(e) => {
                          syncTextareaHeight(e.target);
                          updateBlock(block.id, { body: e.target.value });
                        }}
                        className="w-full resize-none overflow-hidden bg-transparent text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 placeholder:text-zinc-400 focus:outline-none"
                      />
                    </FormattedField>
                  </div>
                )}

                {block.type === 'quote' && (
                  <div className="my-1 pl-3.5 border-l-2 border-indigo-500/70 bg-zinc-50/70 dark:bg-zinc-900/40 py-1.5 pr-3 rounded-r">
                    <FormattedField onOpenWikiLink={onOpenWikiLink}>
                      <textarea
                        ref={(el) => {
                          inputRefs.current[block.id] = el;
                          syncTextareaHeight(el);
                        }}
                        rows={1}
                        value={block.text}
                        disabled={readOnly}
                        spellCheck={spellCheck}
                        placeholder="Quote..."
                        onChange={(e) => {
                          syncTextareaHeight(e.target);
                          updateBlock(block.id, { text: e.target.value });
                        }}
                        onKeyDown={(e) => handleMainKeyDown(e, block)}
                        className={`w-full resize-none overflow-hidden bg-transparent italic leading-relaxed text-zinc-600 dark:text-zinc-300 placeholder:text-zinc-400 focus:outline-none ${sizeClass}`}
                      />
                    </FormattedField>
                  </div>
                )}

                {block.type === 'code' && (
                  <div className="my-1 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-zinc-100">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900 border-b border-zinc-800 text-[11px] font-mono text-zinc-400">
                      <input
                        type="text"
                        value={block.language ?? 'ts'}
                        disabled={readOnly}
                        onChange={(e) =>
                          updateBlock(block.id, { language: e.target.value })
                        }
                        placeholder="lang"
                        className="w-24 bg-transparent text-zinc-300 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(block.text);
                            setCopiedCodeId(block.id);
                            setTimeout(() => setCopiedCodeId(null), 1500);
                          } catch {
                            // ignore
                          }
                        }}
                        className="inline-flex items-center gap-1 hover:text-zinc-100"
                      >
                        {copiedCodeId === block.id ? (
                          <CheckIcon size={12} />
                        ) : (
                          <CopyIcon size={12} />
                        )}
                        <span>{copiedCodeId === block.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <textarea
                      ref={(el) => {
                        inputRefs.current[block.id] = el;
                        syncTextareaHeight(el);
                      }}
                      rows={3}
                      value={block.text}
                      disabled={readOnly}
                      spellCheck={false}
                      placeholder="// Paste or write code..."
                      onChange={(e) => {
                        syncTextareaHeight(e.target);
                        updateBlock(block.id, { text: e.target.value });
                      }}
                      className="w-full resize-none overflow-hidden bg-transparent p-3 text-xs font-mono leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                    />
                  </div>
                )}

                {block.type === 'image' && (
                  <div className="my-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#141720] p-3">
                    {block.url ? (
                      <div className="space-y-2">
                        <FileImage
                          src={block.url}
                          alt={block.text || 'Note attachment'}
                          className="max-h-96 rounded-lg border border-zinc-200/80 dark:border-zinc-800 object-contain"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <FormattedField onOpenWikiLink={onOpenWikiLink}>
                            <input
                              type="text"
                              value={block.text}
                              disabled={readOnly}
                              onChange={(e) =>
                                updateBlock(block.id, { text: e.target.value })
                              }
                              placeholder="Add image caption..."
                              className="flex-1 bg-transparent text-xs text-zinc-500 dark:text-zinc-400 focus:outline-none"
                            />
                          </FormattedField>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { url: '' })}
                              className="text-[11px] text-zinc-400 hover:text-rose-500"
                            >
                              Replace
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        {onUploadImage && (
                          <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium cursor-pointer shrink-0">
                            <UploadIcon size={13} />
                            <span>
                              {uploadingBlockId === block.id
                                ? 'Uploading...'
                                : 'Upload Image'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              className="hidden"
                              disabled={uploadingBlockId === block.id}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                setUploadingBlockId(block.id);
                                try {
                                  const publicUrl = await onUploadImage(file);
                                  updateBlock(block.id, {
                                    url: publicUrl,
                                    text: file.name.replace(/\.[^.]+$/, '') || 'image',
                                  });
                                  window.setTimeout(() => onManualSave?.(), 50);
                                  toast.success('Image uploaded');
                                } catch (err: unknown) {
                                  const msg =
                                    (
                                      err as {
                                        response?: { data?: { error?: string } };
                                      }
                                    )?.response?.data?.error ||
                                    (err instanceof Error
                                      ? err.message
                                      : 'Image upload failed');
                                  toast.error(msg);
                                } finally {
                                  setUploadingBlockId(null);
                                }
                              }}
                            />
                          </label>
                        )}
                        <input
                          type="url"
                          value={imageDraftUrls[block.id] ?? ''}
                          onChange={(e) =>
                            setImageDraftUrls((prev) => ({
                              ...prev,
                              [block.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const url = (imageDraftUrls[block.id] ?? '').trim();
                              if (!url) return;
                              updateBlock(block.id, { url });
                              window.setTimeout(() => onManualSave?.(), 50);
                            }
                          }}
                          placeholder="Or paste https:// image URL and click Apply..."
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const url = (imageDraftUrls[block.id] ?? '').trim();
                            if (!url) return;
                            updateBlock(block.id, { url });
                            window.setTimeout(() => onManualSave?.(), 50);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          Apply
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {block.type === 'table' && (
                  <VisualTableBlock
                    onOpenWikiLink={onOpenWikiLink}
                    block={block}
                    readOnly={readOnly}
                    spellCheck={spellCheck}
                    onUpdateHeader={updateTableHeader}
                    onUpdateCell={updateTableCell}
                    onAddRow={addTableRow}
                    onRemoveRow={removeTableRow}
                    onAddColumn={addTableColumn}
                    onRemoveColumn={removeTableColumn}
                  />
                )}

                {/* Inline Slash Command Menu for this block */}
                {slashState && slashState.blockId === block.id && !readOnly && (
                  <div className="absolute left-0 top-full mt-1 z-40 w-72 max-h-64 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] shadow-2xl p-1.5">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      Turn Into Block{' '}
                      {slashState.query ? `— "${slashState.query}"` : ''}
                    </div>
                    {filteredSlashOptions.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-zinc-400 text-center">
                        No matching block
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        {filteredSlashOptions.map((opt, optIdx) => (
                          <button
                            key={opt.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              transformBlock(block.id, opt);
                            }}
                            onMouseEnter={() =>
                              setSlashState((s) =>
                                s ? { ...s, index: optIdx } : null
                              )
                            }
                            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                              optIdx === slashState.index
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                                : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                            }`}
                          >
                            <span className="p-1.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-300 shrink-0">
                              {opt.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {opt.description}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Bottom 1-Tap Visual Block Strip */}
        {!readOnly && (
          <div className="pt-4 mt-4 border-t border-dashed border-zinc-200/80 dark:border-zinc-800/80 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-400 mr-1">Add block:</span>
            {(
              [
                { type: 'paragraph', label: 'Text', icon: <TypeIcon size={11} /> },
                { type: 'h2', label: 'Heading', icon: <HeadingIcon size={11} /> },
                { type: 'todo', label: 'To-Do', icon: <CheckSquareIcon size={11} /> },
                { type: 'bullet', label: 'Bullet', icon: <ListIcon size={11} /> },
                { type: 'toggle', label: 'Toggle', icon: <ChevronRightIcon size={11} /> },
                { type: 'callout', label: 'Callout', icon: <InfoIcon size={11} /> },
                { type: 'code', label: 'Code', icon: <CodeIcon size={11} /> },
                { type: 'table', label: 'Table', icon: <TableIcon size={11} /> },
                { type: 'image', label: 'Image', icon: <ImageIcon size={11} /> },
                { type: 'divider', label: 'Divider', icon: <MinusIcon size={11} /> },
              ] as const
            ).map((btn) => (
              <button
                key={btn.type}
                type="button"
                onClick={() => insertBlockAfter(null, btn.type)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#141720] hover:border-indigo-400 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 transition-colors"
              >
                {btn.icon}
                <span>{btn.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
