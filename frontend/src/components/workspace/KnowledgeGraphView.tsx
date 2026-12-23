import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import type { Folder, Note, Tag } from '../../types';
import { isHtmlDocument } from '../../utils/htmlImport';
import { isEncryptedContent } from '../../utils/noteCrypto';
import { stripMarkdown } from '../../utils/templates';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  ColumnsIcon,
  FileTextIcon,
  FolderIcon,
  GlobeIcon,
  LockIcon,
  MinusIcon,
  NetworkIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  TagIcon,
  XIcon,
} from '../ui/Icons';
import MobileMenuButton from '../ui/MobileMenuButton';

interface KnowledgeGraphViewProps {
  notes: Note[];
  folders: Folder[];
  tags: Tag[];
  onOpenNote: (note: Note) => void;
  onOpenSplitNote: (note: Note) => void;
}

type GraphNode =
  | {
      id: string;
      kind: 'note';
      note: Note;
      label: string;
      color: string;
      isHtml: boolean;
      isEncrypted: boolean;
      degree: number;
    }
  | {
      id: string;
      kind: 'tag';
      tag: Tag;
      label: string;
      color: string;
      degree: number;
    };

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'wiki' | 'tag';
}

interface Point {
  x: number;
  y: number;
}

const WORLD_WIDTH = 1000;
const WORLD_HEIGHT = 680;
const GOLDEN_ANGLE = 2.399963229728653;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function truncateLabel(text: string, maxLen = 22): string {
  const clean = text.trim() || 'Untitled';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function extractWikiLinks(content: string): string[] {
  if (!content || isHtmlDocument(content) || isEncryptedContent(content)) {
    return [];
  }
  const results: string[] = [];
  const seen = new Set<string>();
  const regex = /\[\[([^\]\n]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const raw = match[1].trim().toLowerCase();
    if (!raw || seen.has(raw)) continue;
    seen.add(raw);
    results.push(raw);
  }
  return results;
}

function computeDeterministicLayout(
  nodes: GraphNode[],
  edges: GraphEdge[]
): Record<string, Point> {
  const count = nodes.length;
  if (count === 0) return {};

  const indexMap = new Map<string, number>();
  const px = new Float64Array(count);
  const py = new Float64Array(count);
  const vx = new Float64Array(count);
  const vy = new Float64Array(count);

  const baseRadius = Math.min(WORLD_WIDTH, WORLD_HEIGHT) * 0.34;

  for (let i = 0; i < count; i++) {
    const node = nodes[i];
    indexMap.set(node.id, i);
    const ratio = count === 1 ? 0 : Math.sqrt((i + 0.5) / count);
    const angle = i * GOLDEN_ANGLE;
    const radius = baseRadius * (0.28 + ratio * 0.95);
    px[i] = Math.cos(angle) * radius;
    py[i] = Math.sin(angle) * radius;
  }

  const edgePairs: Array<{ a: number; b: number; kind: 'wiki' | 'tag' }> = [];
  for (const edge of edges) {
    const a = indexMap.get(edge.source);
    const b = indexMap.get(edge.target);
    if (a !== undefined && b !== undefined && a !== b) {
      edgePairs.push({ a, b, kind: edge.kind });
    }
  }

  // Each round compares every pair, so do fewer rounds for a big graph.
  const iterations = Math.max(25, Math.min(120, Math.round(120 * (400 / count) ** 2)));
  const repulsionK = 6800;
  const gravityK = 0.018;
  const damping = 0.82;

  for (let iter = 0; iter < iterations; iter++) {
    const fx = new Float64Array(count);
    const fy = new Float64Array(count);

    // Pairwise repulsion
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        let dx = px[j] - px[i];
        let dy = py[j] - py[i];
        let distSq = dx * dx + dy * dy;
        if (distSq < 1) {
          dx = (j - i) * 0.5 + 0.5;
          dy = ((i + j) % 2 === 0 ? 1 : -1) * 0.5;
          distSq = dx * dx + dy * dy;
        }
        const dist = Math.sqrt(distSq);
        const minDist = nodes[i].kind === 'note' && nodes[j].kind === 'note' ? 54 : 42;
        const boost = dist < minDist ? 2.1 : 1;
        const force = (repulsionK * boost) / (distSq + 160);
        const rx = (dx / dist) * force;
        const ry = (dy / dist) * force;
        fx[i] -= rx;
        fy[i] -= ry;
        fx[j] += rx;
        fy[j] += ry;
      }
    }

    // Spring attraction along edges
    for (const pair of edgePairs) {
      const dx = px[pair.b] - px[pair.a];
      const dy = py[pair.b] - py[pair.a];
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const idealLen = pair.kind === 'wiki' ? 115 : 95;
      const springK = pair.kind === 'wiki' ? 0.085 : 0.05;
      const pull = (dist - idealLen) * springK;
      const ax = (dx / dist) * pull;
      const ay = (dy / dist) * pull;
      fx[pair.a] += ax;
      fy[pair.a] += ay;
      fx[pair.b] -= ax;
      fy[pair.b] -= ay;
    }

    // Gentle gravity toward center
    const cooling = 1 - iter / (iterations * 1.15);
    for (let i = 0; i < count; i++) {
      fx[i] -= px[i] * gravityK;
      fy[i] -= py[i] * gravityK;
      vx[i] = (vx[i] + fx[i] * cooling) * damping;
      vy[i] = (vy[i] + fy[i] * cooling) * damping;
      px[i] = clamp(px[i] + clamp(vx[i], -24, 24), -WORLD_WIDTH * 0.46, WORLD_WIDTH * 0.46);
      py[i] = clamp(py[i] + clamp(vy[i], -24, 24), -WORLD_HEIGHT * 0.46, WORLD_HEIGHT * 0.46);
    }
  }

  const positions: Record<string, Point> = {};
  for (let i = 0; i < count; i++) {
    positions[nodes[i].id] = { x: px[i], y: py[i] };
  }
  return positions;
}

export default function KnowledgeGraphView({
  notes,
  folders,
  tags,
  onOpenNote,
  onOpenSplitNote,
}: KnowledgeGraphViewProps) {
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [showTags, setShowTags] = useState(true);
  const [hideOrphans, setHideOrphans] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [dragOffsets, setDragOffsets] = useState<Record<string, Point>>({});

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<
    | {
        mode: 'pan';
        startClientX: number;
        startClientY: number;
        startPanX: number;
        startPanY: number;
        moved: boolean;
      }
    | {
        mode: 'node';
        nodeId: string;
        startClientX: number;
        startClientY: number;
        startOffsetX: number;
        startOffsetY: number;
        moved: boolean;
      }
    | null
  >(null);

  const folderColorMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const f of folders) {
      map.set(f.id, f.color || '#6366f1');
    }
    return map;
  }, [folders]);

  const { graphNodes, graphEdges, neighborMap, noteConnections } = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filteredNotes = notes.filter((note) => {
      if (folderFilter === 'unfiled' && note.folderId !== null) return false;
      if (
        folderFilter !== 'all' &&
        folderFilter !== 'unfiled' &&
        String(note.folderId) !== folderFilter
      ) {
        return false;
      }
      if (!q) return true;
      const inTitle = (note.title || '').toLowerCase().includes(q);
      const inFolder = (note.folder?.name || '').toLowerCase().includes(q);
      const inTags = note.tags.some((nt) => nt.tag.name.toLowerCase().includes(q));
      const inContent =
        !isHtmlDocument(note.content) &&
        !isEncryptedContent(note.content) &&
        note.content.toLowerCase().includes(q);
      return inTitle || inFolder || inTags || inContent;
    });

    const titleToNoteId = new Map<string, number>();
    const includedNoteIds = new Set<number>();
    for (const n of filteredNotes) {
      includedNoteIds.add(n.id);
      const key = (n.title || '').trim().toLowerCase();
      if (key && key !== 'untitled note' && !titleToNoteId.has(key)) {
        titleToNoteId.set(key, n.id);
      }
    }

    const rawEdges: GraphEdge[] = [];
    const edgeSeen = new Set<string>();
    const degrees = new Map<string, number>();
    const neighbors = new Map<string, Set<string>>();
    const noteLinks = new Map<number, { incoming: Note[]; outgoing: Note[] }>();

    const noteById = new Map<number, Note>();
    for (const n of filteredNotes) {
      noteById.set(n.id, n);
      noteLinks.set(n.id, { incoming: [], outgoing: [] });
    }

    const bumpEdge = (a: string, b: string) => {
      degrees.set(a, (degrees.get(a) ?? 0) + 1);
      degrees.set(b, (degrees.get(b) ?? 0) + 1);
      if (!neighbors.has(a)) neighbors.set(a, new Set());
      if (!neighbors.has(b)) neighbors.set(b, new Set());
      neighbors.get(a)!.add(b);
      neighbors.get(b)!.add(a);
    };

    // Wiki-link edges (matching BacklinksPanel.tsx regex)
    for (const sourceNote of filteredNotes) {
      const targets = extractWikiLinks(sourceNote.content);
      for (const targetTitle of targets) {
        const targetNoteId = titleToNoteId.get(targetTitle);
        if (!targetNoteId || targetNoteId === sourceNote.id) continue;
        if (!includedNoteIds.has(targetNoteId)) continue;
        const targetNote = noteById.get(targetNoteId);
        if (targetNote) {
          noteLinks.get(sourceNote.id)!.outgoing.push(targetNote);
          noteLinks.get(targetNoteId)!.incoming.push(sourceNote);
        }
        const pairKey =
          sourceNote.id < targetNoteId
            ? `w:${sourceNote.id}-${targetNoteId}`
            : `w:${targetNoteId}-${sourceNote.id}`;
        if (edgeSeen.has(pairKey)) continue;
        edgeSeen.add(pairKey);
        const sId = `note-${sourceNote.id}`;
        const tId = `note-${targetNoteId}`;
        rawEdges.push({ id: pairKey, source: sId, target: tId, kind: 'wiki' });
        bumpEdge(sId, tId);
      }
    }

    // Tag hub nodes and edges
    const tagById = new Map<number, Tag>();
    for (const t of tags) tagById.set(t.id, t);
    const activeTags = new Map<number, Tag>();

    if (showTags) {
      for (const note of filteredNotes) {
        for (const nt of note.tags) {
          const fullTag = tagById.get(nt.tagId) ?? nt.tag;
          if (!fullTag) continue;
          activeTags.set(fullTag.id, fullTag);
          const edgeKey = `t:${note.id}-${fullTag.id}`;
          if (edgeSeen.has(edgeKey)) continue;
          edgeSeen.add(edgeKey);
          const sId = `note-${note.id}`;
          const tId = `tag-${fullTag.id}`;
          rawEdges.push({ id: edgeKey, source: sId, target: tId, kind: 'tag' });
          bumpEdge(sId, tId);
        }
      }
    }

    const builtNodes: GraphNode[] = [];
    for (const note of filteredNotes) {
      const id = `note-${note.id}`;
      const deg = degrees.get(id) ?? 0;
      if (hideOrphans && deg === 0) continue;
      const isHtml = isHtmlDocument(note.content);
      const isEncrypted = isEncryptedContent(note.content);
      const color = isEncrypted
        ? '#f59e0b'
        : isHtml
          ? '#0ea5e9'
          : (note.folderId !== null ? folderColorMap.get(note.folderId) : undefined) ||
            '#6366f1';

      builtNodes.push({
        id,
        kind: 'note',
        note,
        label: note.title || 'Untitled Note',
        color,
        isHtml,
        isEncrypted,
        degree: deg,
      });
    }

    if (showTags) {
      for (const tag of activeTags.values()) {
        const id = `tag-${tag.id}`;
        const deg = degrees.get(id) ?? 0;
        if (hideOrphans && deg === 0) continue;
        builtNodes.push({
          id,
          kind: 'tag',
          tag,
          label: `#${tag.name}`,
          color: tag.color || '#64748b',
          degree: deg,
        });
      }
    }

    const validIds = new Set(builtNodes.map((n) => n.id));
    const filteredEdges = rawEdges.filter(
      (e) => validIds.has(e.source) && validIds.has(e.target)
    );

    return {
      graphNodes: builtNodes,
      graphEdges: filteredEdges,
      neighborMap: neighbors,
      noteConnections: noteLinks,
    };
  }, [notes, tags, search, folderFilter, showTags, hideOrphans, folderColorMap]);

  const basePositions = useMemo(
    () => computeDeterministicLayout(graphNodes, graphEdges),
    [graphNodes, graphEdges]
  );

  const nodePositions = useMemo(() => {
    const merged: Record<string, Point> = {};
    for (const node of graphNodes) {
      const base = basePositions[node.id] ?? { x: 0, y: 0 };
      const offset = dragOffsets[node.id];
      merged[node.id] = offset
        ? { x: base.x + offset.x, y: base.y + offset.y }
        : base;
    }
    return merged;
  }, [graphNodes, basePositions, dragOffsets]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const n of graphNodes) map.set(n.id, n);
    return map;
  }, [graphNodes]);

  const activeFocusId = hoveredNodeId ?? selectedNodeId;
  const focusedNeighbors = activeFocusId ? neighborMap.get(activeFocusId) : undefined;
  const selectedNode = selectedNodeId ? (nodeMap.get(selectedNodeId) ?? null) : null;

  const clientDeltaToWorld = (dx: number, dy: number): Point => {
    const svg = svgRef.current;
    if (!svg) return { x: dx / zoom, y: dy / zoom };
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: dx / zoom, y: dy / zoom };
    const scaleX = WORLD_WIDTH / zoom / rect.width;
    const scaleY = WORLD_HEIGHT / zoom / rect.height;
    return { x: dx * scaleX, y: dy * scaleY };
  };

  const handleCanvasPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
    };
  };

  const handleNodePointerDown = (e: ReactPointerEvent<SVGGElement>, nodeId: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const svg = svgRef.current;
    if (svg) svg.setPointerCapture(e.pointerId);
    const existingOffset = dragOffsets[nodeId] ?? { x: 0, y: 0 };
    dragStateRef.current = {
      mode: 'node',
      nodeId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffsetX: existingOffset.x,
      startOffsetY: existingOffset.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const state = dragStateRef.current;
    if (!state) return;
    const rawDx = e.clientX - state.startClientX;
    const rawDy = e.clientY - state.startClientY;
    if (!state.moved && Math.hypot(rawDx, rawDy) > 4) {
      state.moved = true;
    }
    const worldDelta = clientDeltaToWorld(rawDx, rawDy);
    if (state.mode === 'pan') {
      setPan({
        x: state.startPanX - worldDelta.x,
        y: state.startPanY - worldDelta.y,
      });
    } else {
      setDragOffsets((prev) => ({
        ...prev,
        [state.nodeId]: {
          x: state.startOffsetX + worldDelta.x,
          y: state.startOffsetY + worldDelta.y,
        },
      }));
    }
  };

  const handlePointerUp = () => {
    const state = dragStateRef.current;
    dragStateRef.current = null;
    if (!state) return;
    if (!state.moved) {
      if (state.mode === 'node') {
        setSelectedNodeId((prev) => (prev === state.nodeId ? null : state.nodeId));
      } else {
        setSelectedNodeId(null);
      }
    }
  };

  const handleWheel = (e: ReactWheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => clamp(Number((z * factor).toFixed(3)), 0.35, 2.8));
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragOffsets({});
  };

  const viewWidth = WORLD_WIDTH / zoom;
  const viewHeight = WORLD_HEIGHT / zoom;
  const viewBox = `${pan.x - viewWidth / 2} ${pan.y - viewHeight / 2} ${viewWidth} ${viewHeight}`;

  const selectedSnippet = useMemo(() => {
    if (!selectedNode || selectedNode.kind !== 'note') return '';
    if (selectedNode.isEncrypted) {
      return 'End-to-end encrypted with AES-256-GCM. Open the note to unlock.';
    }
    if (selectedNode.isHtml) {
      return 'Saved HTML web document. Open in main editor or Split View to interact with it.';
    }
    const plain = stripMarkdown(selectedNode.note.content).trim();
    if (!plain) return 'Empty note — add content or [[wiki-links]] to grow your graph.';
    return plain.length > 220 ? `${plain.slice(0, 220)}…` : plain;
  }, [selectedNode]);

  const selectedConnectedNotes = useMemo(() => {
    if (!selectedNode) return { incoming: [] as Note[], outgoing: [] as Note[], tagged: [] as Note[] };
    if (selectedNode.kind === 'note') {
      const links = noteConnections.get(selectedNode.note.id);
      const uniqueById = (list: Note[]) => {
        const seen = new Set<number>();
        return list.filter((n) => {
          if (seen.has(n.id)) return false;
          seen.add(n.id);
          return true;
        });
      };
      return {
        incoming: uniqueById(links?.incoming ?? []),
        outgoing: uniqueById(links?.outgoing ?? []),
        tagged: [] as Note[],
      };
    }
    const ids = neighborMap.get(selectedNode.id) ?? new Set<string>();
    const taggedNotes: Note[] = [];
    for (const id of ids) {
      const n = nodeMap.get(id);
      if (n && n.kind === 'note') taggedNotes.push(n.note);
    }
    return { incoming: [], outgoing: [], tagged: taggedNotes };
  }, [selectedNode, noteConnections, neighborMap, nodeMap]);

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-[#f8f9fc] dark:bg-[#0d0f15] overflow-hidden">
      {/* Header Toolbar */}
      <header className="px-4 sm:px-5 py-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#11131b]/90 backdrop-blur flex flex-wrap items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-2 mr-1">
          <MobileMenuButton />
          <div className="h-8 w-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <NetworkIcon size={16} />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
              Knowledge Graph
            </h1>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight">
              Visual map of [[wiki-links]] and tags
            </p>
          </div>
        </div>

        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-300 tabular-nums border border-zinc-200/70 dark:border-zinc-700/70">
          {graphNodes.length} nodes · {graphEdges.length} links
        </span>

        <div className="flex-1 min-w-[160px] max-w-xs relative ml-auto">
          <SearchIcon
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter nodes..."
            className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-400"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            >
              <XIcon size={12} />
            </button>
          )}
        </div>

        <select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value)}
          aria-label="Filter by notebook"
          className="px-2.5 py-1.5 rounded-lg text-xs border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0f1117] text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-400"
        >
          <option value="all">All Notebooks</option>
          <option value="unfiled">Unfiled</option>
          {folders.map((f) => (
            <option key={f.id} value={String(f.id)}>
              {f.icon} {f.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setShowTags((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
            showTags
              ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/70 text-indigo-700 dark:text-indigo-300'
              : 'bg-zinc-50 dark:bg-[#0f1117] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <TagIcon size={12} />
          <span>Show Tags</span>
        </button>

        <button
          type="button"
          onClick={() => setHideOrphans((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
            hideOrphans
              ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/70 text-indigo-700 dark:text-indigo-300'
              : 'bg-zinc-50 dark:bg-[#0f1117] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
          }`}
        >
          <span>Hide Orphans</span>
        </button>

        <ToolGuideButton guideId="knowledge-graph" />
      </header>

      {/* Main Graph Area + Inspector */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div className="flex-1 min-w-0 h-full relative">
          {graphNodes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center">
              <div className="h-12 w-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mb-3">
                <NetworkIcon size={24} />
              </div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No matching nodes to display
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
                {hideOrphans
                  ? 'Turn off "Hide Orphans" or connect notes with [[Note Title]] wiki-links and tags.'
                  : 'Create notes, add tags, or clear your active filter to see your knowledge graph.'}
              </p>
              {(search || folderFilter !== 'all' || hideOrphans) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFolderFilter('all');
                    setHideOrphans(false);
                  }}
                  className="mt-4 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <svg
              ref={svgRef}
              viewBox={viewBox}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              className="w-full h-full cursor-grab active:cursor-grabbing select-none touch-none"
            >
              {/* Subtle dot grid backdrop */}
              <defs>
                <pattern
                  id="graph-dot-grid"
                  width="36"
                  height="36"
                  patternUnits="userSpaceOnUse"
                >
                  <circle
                    cx="2"
                    cy="2"
                    r="1"
                    className="fill-zinc-300/70 dark:fill-zinc-800"
                  />
                </pattern>
              </defs>
              <rect
                x={pan.x - viewWidth}
                y={pan.y - viewHeight}
                width={viewWidth * 2}
                height={viewHeight * 2}
                fill="url(#graph-dot-grid)"
              />

              {/* Edges */}
              <g>
                {graphEdges.map((edge) => {
                  const s = nodePositions[edge.source];
                  const t = nodePositions[edge.target];
                  if (!s || !t) return null;
                  const isConnected =
                    activeFocusId !== null &&
                    (edge.source === activeFocusId || edge.target === activeFocusId);
                  const isDimmed = activeFocusId !== null && !isConnected;
                  const isWiki = edge.kind === 'wiki';
                  return (
                    <line
                      key={edge.id}
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={isWiki ? '#6366f1' : '#94a3b8'}
                      strokeWidth={isConnected ? 2.2 : isWiki ? 1.4 : 1.1}
                      strokeDasharray={isWiki ? undefined : '4 4'}
                      strokeOpacity={isDimmed ? 0.12 : isConnected ? 0.95 : isWiki ? 0.55 : 0.45}
                    />
                  );
                })}
              </g>

              {/* Nodes */}
              <g>
                {graphNodes.map((node) => {
                  const pos = nodePositions[node.id];
                  if (!pos) return null;
                  const isFocused = activeFocusId === node.id;
                  const isNeighbor = Boolean(focusedNeighbors?.has(node.id));
                  const isDimmed =
                    activeFocusId !== null && !isFocused && !isNeighbor;
                  const isSelected = selectedNodeId === node.id;

                  const baseR =
                    node.kind === 'tag'
                      ? clamp(7 + node.degree * 1.4, 7, 15)
                      : clamp(8 + node.degree * 2.1, 8, 21);

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onPointerDown={(e) => handleNodePointerDown(e, node.id)}
                      onPointerEnter={() => setHoveredNodeId(node.id)}
                      onPointerLeave={() =>
                        setHoveredNodeId((prev) => (prev === node.id ? null : prev))
                      }
                      style={{ cursor: 'pointer', opacity: isDimmed ? 0.2 : 1 }}
                    >
                      {(isSelected || isFocused) && (
                        <circle
                          r={baseR + 5}
                          fill="none"
                          stroke={node.color}
                          strokeOpacity={0.4}
                          strokeWidth={2.5}
                        />
                      )}

                      {node.kind === 'tag' ? (
                        <rect
                          x={-baseR}
                          y={-baseR}
                          width={baseR * 2}
                          height={baseR * 2}
                          rx={baseR * 0.45}
                          transform="rotate(45)"
                          fill={node.color}
                          fillOpacity={0.85}
                          stroke="white"
                          strokeWidth={1.5}
                          className="dark:stroke-[#0d0f15]"
                        />
                      ) : (
                        <circle
                          r={baseR}
                          fill={node.color}
                          stroke="white"
                          strokeWidth={1.8}
                          className="dark:stroke-[#0d0f15]"
                        />
                      )}

                      <text
                        y={baseR + 13}
                        textAnchor="middle"
                        fontSize={isFocused || isSelected ? 11.5 : 10}
                        fontWeight={isFocused || isSelected ? 600 : 500}
                        className="fill-zinc-700 dark:fill-zinc-200 pointer-events-none"
                      >
                        {truncateLabel(node.label, isFocused || isSelected ? 30 : 20)}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Legend */}
          <div className="absolute left-3 bottom-3 hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#141722]/90 border border-zinc-200/80 dark:border-zinc-800/80 backdrop-blur text-[10px] text-zinc-500 dark:text-zinc-400 shadow-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
              Note
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
              HTML
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Locked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rotate-45 rounded-[2px] bg-slate-500" />
              Tag Hub
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-indigo-500" />
              [[Link]]
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t border-dashed border-slate-400" />
              Tag
            </span>
          </div>

          {/* Zoom Controls */}
          <div className="absolute right-3 bottom-3 flex items-center gap-1 p-1 rounded-xl bg-white/95 dark:bg-[#141722]/95 border border-zinc-200/80 dark:border-zinc-800/80 shadow-sm">
            <button
              type="button"
              onClick={() => setZoom((z) => clamp(Number((z * 0.82).toFixed(3)), 0.35, 2.8))}
              title="Zoom out"
              className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <MinusIcon size={14} />
            </button>
            <span className="px-1.5 text-[11px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clamp(Number((z * 1.22).toFixed(3)), 0.35, 2.8))}
              title="Zoom in"
              className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <PlusIcon size={14} />
            </button>
            <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700 mx-0.5" />
            <button
              type="button"
              onClick={handleResetView}
              title="Reset view & node positions"
              className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RotateCcwIcon size={13} />
            </button>
          </div>
        </div>

        {/* Side Inspector Panel */}
        {selectedNode && (
          <aside className="absolute right-0 top-0 bottom-0 w-72 sm:w-80 lg:static bg-white dark:bg-[#13151e] border-l border-zinc-200/80 dark:border-zinc-800/80 flex flex-col shrink-0 shadow-xl lg:shadow-none z-20">
            <div className="px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {selectedNode.kind === 'note' ? (
                    <span className="text-lg shrink-0">
                      {selectedNode.note.icon || (selectedNode.isHtml ? '🌐' : selectedNode.isEncrypted ? '🔒' : '📝')}
                    </span>
                  ) : (
                    <span
                      className="w-3.5 h-3.5 rounded-[4px] rotate-45 shrink-0"
                      style={{ backgroundColor: selectedNode.color }}
                    />
                  )}
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {selectedNode.label}
                  </h2>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {selectedNode.kind === 'note' ? (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        selectedNode.isEncrypted
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                          : selectedNode.isHtml
                            ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                            : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      }`}
                    >
                      {selectedNode.isEncrypted ? (
                        <LockIcon size={10} />
                      ) : selectedNode.isHtml ? (
                        <GlobeIcon size={10} />
                      ) : (
                        <FileTextIcon size={10} />
                      )}
                      {selectedNode.isEncrypted
                        ? 'Encrypted'
                        : selectedNode.isHtml
                          ? 'HTML Document'
                          : 'Note'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      <TagIcon size={10} />
                      Tag Hub
                    </span>
                  )}
                  <span className="text-[10px] text-zinc-400 tabular-nums">
                    {selectedNode.degree} connection{selectedNode.degree === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Close inspector"
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <XIcon size={14} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {selectedNode.kind === 'note' ? (
                <>
                  {selectedNode.note.folder && (
                    <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                      <FolderIcon size={13} className="text-zinc-400" />
                      <span>
                        {selectedNode.note.folder.icon} {selectedNode.note.folder.name}
                      </span>
                    </div>
                  )}

                  {selectedNode.note.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedNode.note.tags.map((nt) => (
                        <button
                          key={nt.tagId}
                          type="button"
                          onClick={() => {
                            const tagNodeId = `tag-${nt.tagId}`;
                            if (nodeMap.has(tagNodeId)) setSelectedNodeId(tagNodeId);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: nt.tag.color || '#6366f1' }}
                          />
                          #{nt.tag.name}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800/70 text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {selectedSnippet}
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenNote(selectedNode.note)}
                      className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <FileTextIcon size={13} />
                      <span>Open Note</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSplitNote(selectedNode.note)}
                      className="w-full py-2 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#1a1d27] hover:border-indigo-400 text-zinc-800 dark:text-zinc-200 font-medium hidden lg:flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <ColumnsIcon size={13} />
                      <span>Open in Split View</span>
                    </button>
                  </div>

                  {(selectedConnectedNotes.outgoing.length > 0 ||
                    selectedConnectedNotes.incoming.length > 0) && (
                    <div className="space-y-3 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                      {selectedConnectedNotes.outgoing.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            Links To ({selectedConnectedNotes.outgoing.length})
                          </div>
                          {selectedConnectedNotes.outgoing.map((n) => (
                            <button
                              key={`out-${n.id}`}
                              type="button"
                              onClick={() => setSelectedNodeId(`note-${n.id}`)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0f1117] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-zinc-700 dark:text-zinc-200 truncate flex items-center gap-1.5"
                            >
                              <span>{n.icon || '📝'}</span>
                              <span className="truncate">{n.title}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {selectedConnectedNotes.incoming.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            Backlinks ({selectedConnectedNotes.incoming.length})
                          </div>
                          {selectedConnectedNotes.incoming.map((n) => (
                            <button
                              key={`in-${n.id}`}
                              type="button"
                              onClick={() => setSelectedNodeId(`note-${n.id}`)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0f1117] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-zinc-700 dark:text-zinc-200 truncate flex items-center gap-1.5"
                            >
                              <span>{n.icon || '📝'}</span>
                              <span className="truncate">{n.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Tagged Notes ({selectedConnectedNotes.tagged.length})
                  </div>
                  {selectedConnectedNotes.tagged.length === 0 ? (
                    <p className="text-zinc-500">No visible notes carry this tag.</p>
                  ) : (
                    selectedConnectedNotes.tagged.map((n) => (
                      <div
                        key={`tag-note-${n.id}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/60 dark:border-zinc-800/60"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(`note-${n.id}`)}
                          className="min-w-0 flex-1 text-left flex items-center gap-1.5 text-zinc-700 dark:text-zinc-200 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          <span>{n.icon || (isHtmlDocument(n.content) ? '🌐' : '📝')}</span>
                          <span className="truncate">{n.title}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenNote(n)}
                          className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                        >
                          Open
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
