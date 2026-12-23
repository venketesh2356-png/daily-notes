import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import { useCloudModule } from '../../hooks/useCloudModule';
import { ToolGuideButton } from '../ui/ToolGuide';
import { prepareLaterChange } from '../../utils/cloudModules';
import { wrapHtmlDocument } from '../../utils/htmlImport';
import { putBackUnder } from '../../utils/undo';
import { showUndoToast } from '../../utils/undoToast';
import {
  DownloadIcon,
  EraserIcon,
  PanelLeftIcon,
  PenToolIcon,
  PlusIcon,
  RedoIcon,
  SaveIcon,
  TrashIcon,
  UndoIcon,
} from '../ui/Icons';

type CanvasTool =
  | 'pen'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'text'
  | 'eraser';

type BgPattern = 'dots' | 'grid' | 'plain';

interface CanvasElement {
  id: string;
  tool: CanvasTool;
  color: string;
  size: number;
  points: { x: number; y: number }[];
  text?: string;
}

interface CanvasBoard {
  id: string;
  name: string;
  bg: BgPattern;
  elements: CanvasElement[];
}

interface ClearedDrawing {
  boardId: string;
  elements: CanvasElement[];
  toastId?: string;
}

interface CanvasStudioViewProps {
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
}

const DEFAULT_BOARDS: CanvasBoard[] = [
  {
    id: 'board-1',
    name: 'Architecture & Sketch',
    bg: 'dots',
    elements: [],
  },
];

const COLORS = [
  '#18181b',
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#ffffff',
];

function drawElement(ctx: CanvasRenderingContext2D, el: CanvasElement) {
  if (el.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (el.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.lineWidth = el.size * 3;
  } else if (el.tool === 'highlighter') {
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = el.color;
    ctx.lineWidth = el.size * 3.5;
  } else {
    ctx.strokeStyle = el.color;
    ctx.fillStyle = el.color;
    ctx.lineWidth = el.size;
  }

  const start = el.points[0];
  const end = el.points[el.points.length - 1];

  if (el.tool === 'pen' || el.tool === 'highlighter' || el.tool === 'eraser') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (let i = 1; i < el.points.length; i++) {
      ctx.lineTo(el.points[i].x, el.points[i].y);
    }
    if (el.points.length === 1) {
      ctx.lineTo(start.x + 0.1, start.y + 0.1);
    }
    ctx.stroke();
  } else if (el.tool === 'line') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  } else if (el.tool === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLen = Math.max(10, el.size * 3.2);
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - headLen * Math.cos(angle - Math.PI / 6),
      end.y - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - headLen * Math.cos(angle + Math.PI / 6),
      end.y - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  } else if (el.tool === 'rect') {
    ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
  } else if (el.tool === 'circle') {
    const rx = Math.abs(end.x - start.x) / 2;
    const ry = Math.abs(end.y - start.y) / 2;
    const cx = (start.x + end.x) / 2;
    const cy = (start.y + end.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(rx, 1), Math.max(ry, 1), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (el.tool === 'text' && el.text) {
    ctx.font = `${Math.max(14, el.size * 4)}px Inter, system-ui, sans-serif`;
    ctx.fillText(el.text, start.x, start.y);
  }

  ctx.restore();
}

/** A mouse reports far more points than a line needs, which filled up storage. */
function compactPoints(points: CanvasElement['points']): CanvasElement['points'] {
  const out: CanvasElement['points'] = [];
  points.forEach((p, i) => {
    const pt = { x: Math.round(p.x), y: Math.round(p.y) };
    const last = out[out.length - 1];
    if (
      !last ||
      i === points.length - 1 ||
      Math.hypot(pt.x - last.x, pt.y - last.y) >= 2
    ) {
      out.push(pt);
    }
  });
  return out;
}

export default function CanvasStudioView({ onSaveToNote }: CanvasStudioViewProps) {
  const { sidebarCollapsed, toggleSidebar, setMobileSidebarOpen, theme } = useUIStore();
  const { data: boards, setData: setBoards, syncing } = useCloudModule<CanvasBoard[]>(
    'canvas_boards',
    DEFAULT_BOARDS
  );

  const [activeBoardId, setActiveBoardId] = useState<string>('board-1');
  const [tool, setTool] = useState<CanvasTool>('pen');
  const [color, setColor] = useState<string>(theme === 'dark' ? '#ffffff' : '#4f46e5');
  const [size, setSize] = useState<number>(3);
  const [draftElement, setDraftElement] = useState<CanvasElement | null>(null);
  const [redoStack, setRedoStack] = useState<CanvasElement[]>([]);
  const [clearedStack, setClearedStack] = useState<ClearedDrawing[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeBoard =
    boards.find((b) => b.id === activeBoardId) ?? boards[0] ?? DEFAULT_BOARDS[0];

  const lastCleared = clearedStack.findLast((c) => c.boardId === activeBoard.id);
  const canUndo = activeBoard.elements.length > 0 || lastCleared !== undefined;

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const el of activeBoard.elements) {
      drawElement(ctx, el);
    }
    if (draftElement) {
      drawElement(ctx, draftElement);
    }
  }, [activeBoard.elements, draftElement]);

  useEffect(() => {
    const syncSize = () => {
      const canvas = canvasRef.current;
      const box = containerRef.current;
      if (!canvas || !box) return;
      canvas.width = box.clientWidth;
      canvas.height = box.clientHeight;
      renderCanvas();
    };
    syncSize();
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, [renderCanvas]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPoint(e);
    if (tool === 'text') {
      const label = window.prompt('Enter text label:');
      if (!label || !label.trim()) return;
      const textEl: CanvasElement = {
        id: `el-${Date.now()}`,
        tool: 'text',
        color,
        size,
        points: [pt],
        text: label.trim(),
      };
      setBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id
            ? { ...b, elements: [...b.elements, textEl] }
            : b
        )
      );
      setRedoStack([]);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDraftElement({
      id: `el-${Date.now()}`,
      tool,
      color,
      size,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draftElement) return;
    const pt = getPoint(e);
    setDraftElement((prev) => {
      if (!prev) return null;
      if (prev.tool === 'pen' || prev.tool === 'highlighter' || prev.tool === 'eraser') {
        return { ...prev, points: [...prev.points, pt] };
      }
      return { ...prev, points: [prev.points[0], pt] };
    });
  };

  const handlePointerUp = () => {
    if (!draftElement) return;
    const completed = { ...draftElement, points: compactPoints(draftElement.points) };
    setDraftElement(null);
    setRedoStack([]);
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoard.id
          ? { ...b, elements: [...b.elements, completed] }
          : b
      )
    );
  };

  const restoreCleared = (
    cleared: ClearedDrawing,
    change: (updater: (now: CanvasBoard[]) => CanvasBoard[]) => void
  ) => {
    change((now) =>
      now.map((b) =>
        b.id === cleared.boardId
          ? { ...b, elements: putBackUnder(b.elements, cleared.elements) }
          : b
      )
    );
    setClearedStack((s) => s.filter((c) => c !== cleared));
    toast.dismiss(cleared.toastId);
  };

  const handleUndo = () => {
    if (activeBoard.elements.length === 0) {
      if (lastCleared) restoreCleared(lastCleared, setBoards);
      return;
    }
    const removed = activeBoard.elements[activeBoard.elements.length - 1];
    setRedoStack((r) => [...r, removed]);
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoard.id ? { ...b, elements: b.elements.slice(0, -1) } : b
      )
    );
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const restored = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoard.id ? { ...b, elements: [...b.elements, restored] } : b
      )
    );
  };

  const handleClear = () => {
    if (activeBoard.elements.length === 0) return;
    const cleared: ClearedDrawing = { boardId: activeBoard.id, elements: activeBoard.elements };
    const change = prepareLaterChange<CanvasBoard[]>('canvas_boards');
    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoard.id ? { ...b, elements: [] } : b))
    );
    setRedoStack([]);
    setClearedStack((s) => [...s, cleared]);
    cleared.toastId = showUndoToast(`Cleared "${activeBoard.name}"`, () =>
      restoreCleared(cleared, change)
    );
  };

  const buildCompositePngDataUrl = (): string | null => {
    const src = canvasRef.current;
    if (!src) return null;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = theme === 'dark' ? '#0f1117' : '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    return out.toDataURL('image/png');
  };

  const handleDownloadPng = () => {
    const url = buildCompositePngDataUrl();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeBoard.name.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
    toast.success('PNG downloaded');
  };

  const handleSaveToNotes = async () => {
    const url = buildCompositePngDataUrl();
    if (!url) return;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${activeBoard.name}</title><style>body{margin:0;padding:24px;font-family:system-ui,sans-serif;background:#0f1117;color:#f4f4f5;display:flex;flex-direction:column;align-items:center}img{max-width:100%;border-radius:12px;border:1px solid #27272a;background:#fff}h1{font-size:18px;margin-bottom:16px}</style></head><body><h1>${activeBoard.name}</h1><img src="${url}" alt="${activeBoard.name}"/></body></html>`;
    await onSaveToNote(activeBoard.name, wrapHtmlDocument(html), '🎨');
  };

  const handleNewBoard = () => {
    const name = window.prompt('New canvas board name:', `Sketch ${boards.length + 1}`);
    if (!name || !name.trim()) return;
    const next: CanvasBoard = {
      id: `board-${Date.now()}`,
      name: name.trim(),
      bg: 'dots',
      elements: [],
    };
    setBoards((prev) => [...prev, next]);
    setActiveBoardId(next.id);
    setRedoStack([]);
  };

  const bgStyle: React.CSSProperties =
    activeBoard.bg === 'dots'
      ? {
          backgroundImage:
            theme === 'dark'
              ? 'radial-gradient(#27272a 1px, transparent 1px)'
              : 'radial-gradient(#d4d4d8 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }
      : activeBoard.bg === 'grid'
      ? {
          backgroundImage:
            theme === 'dark'
              ? 'linear-gradient(to right, #1f2230 1px, transparent 1px), linear-gradient(to bottom, #1f2230 1px, transparent 1px)'
              : 'linear-gradient(to right, #e4e4e7 1px, transparent 1px), linear-gradient(to bottom, #e4e4e7 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }
      : {};

  return (
    <div className="flex-1 h-full flex flex-col bg-white dark:bg-[#0f1117] overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-2 bg-white/95 dark:bg-[#13151d]/95 border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open menu"
            className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <PanelLeftIcon size={16} />
          </button>
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <PanelLeftIcon size={16} />
            </button>
          )}
          <PenToolIcon size={16} className="hidden sm:block text-violet-500 shrink-0" />
          <select
            value={activeBoard.id}
            onChange={(e) => {
              setActiveBoardId(e.target.value);
              setRedoStack([]);
            }}
            aria-label="Board"
            className="min-w-0 truncate text-xs font-semibold bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id} className="dark:bg-[#161922]">
                {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleNewBoard}
            title="New Board"
            className="p-1 shrink-0 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <PlusIcon size={14} />
          </button>
          <span className="text-[11px] text-zinc-400 hidden sm:inline">
            {syncing ? '· Saving...' : '· Synced'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ToolGuideButton guideId="canvas" />
          <button
            type="button"
            onClick={handleDownloadPng}
            aria-label="Download PNG"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <DownloadIcon size={13} />
            <span className="hidden sm:inline">PNG</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSaveToNotes()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            <SaveIcon size={13} />
            <span>
              Save<span className="hidden sm:inline"> to HTML</span>
            </span>
          </button>
        </div>
      </header>

      {/* Toolbar */}
      <div className="px-4 py-2 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/90 dark:bg-[#13151d] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center flex-wrap gap-1">
          {(
            [
              ['pen', 'Pen'],
              ['highlighter', 'Highlight'],
              ['line', 'Line'],
              ['arrow', 'Arrow'],
              ['rect', 'Box'],
              ['circle', 'Circle'],
              ['text', 'Text'],
            ] as [CanvasTool, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                tool === id
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
              tool === 'eraser'
                ? 'bg-rose-600 text-white'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            <EraserIcon size={12} />
            <span>Eraser</span>
          </button>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`w-4 h-4 rounded-full border border-zinc-300 dark:border-zinc-600 ${
                  color === c ? 'ring-2 ring-offset-1 ring-indigo-500' : ''
                }`}
              />
            ))}
          </div>

          <select
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            className="px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
          >
            <option value={2}>Thin (2px)</option>
            <option value={4}>Medium (4px)</option>
            <option value={8}>Bold (8px)</option>
            <option value={14}>Heavy (14px)</option>
          </select>

          <select
            value={activeBoard.bg}
            onChange={(e) =>
              setBoards((prev) =>
                prev.map((b) =>
                  b.id === activeBoard.id
                    ? { ...b, bg: e.target.value as BgPattern }
                    : b
                )
              )
            }
            className="px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
          >
            <option value="dots">Dots</option>
            <option value="grid">Grid</option>
            <option value="plain">Plain</option>
          </select>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-35"
            title="Undo"
          >
            <UndoIcon size={13} />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-35"
            title="Redo"
          >
            <RedoIcon size={13} />
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={activeBoard.elements.length === 0}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-rose-500 disabled:opacity-35 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            title="Clear canvas"
          >
            <TrashIcon size={13} />
          </button>
        </div>
      </div>

      {/* Drawing Surface */}
      <div
        ref={containerRef}
        style={bgStyle}
        className="flex-1 relative overflow-hidden touch-none select-none bg-white dark:bg-[#0f1117]"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full block cursor-crosshair"
        />
      </div>
    </div>
  );
}
