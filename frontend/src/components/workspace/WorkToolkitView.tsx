import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useUIStore } from '../../store/uiStore';
import { ambientAudio, type AmbientAudioState, type AmbientChannel } from '../../utils/ambientAudio';
import { ToolGuideButton } from '../ui/ToolGuide';
import {
  computeLineDiff,
  contrastRatio,
  convertUnit,
  csvToJson,
  evaluateMathExpression,
  generateSecurePassword,
  generateUuid,
  getUnitsForCategory,
  hexToRgb,
  jsonToCsv,
  rgbToHsl,
  sha256Hex,
  type UnitCategory,
} from '../../utils/toolkitUtils';
import {
  CalculatorIcon,
  ClockIcon,
  CodeIcon,
  CopyIcon,
  FileTextIcon,
  HeadphonesIcon,
  PaletteIcon,
  PanelLeftIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SaveIcon,
  ScaleIcon,
  ShieldIcon,
  TrashIcon,
  WrenchIcon,
} from '../ui/Icons';

interface WorkToolkitViewProps {
  onSaveToNote: (title: string, content: string, icon?: string) => Promise<void>;
}

type ToolId =
  | 'calc'
  | 'text'
  | 'dev'
  | 'clock'
  | 'security'
  | 'color'
  | 'audio'
  | 'decision';

const WORLD_ZONES = [
  { label: 'India (IST)', tz: 'Asia/Kolkata' },
  { label: 'London (GMT/BST)', tz: 'Europe/London' },
  { label: 'New York (ET)', tz: 'America/New_York' },
  { label: 'San Francisco (PT)', tz: 'America/Los_Angeles' },
  { label: 'Berlin (CET)', tz: 'Europe/Berlin' },
  { label: 'Singapore (SGT)', tz: 'Asia/Singapore' },
  { label: 'Tokyo (JST)', tz: 'Asia/Tokyo' },
  { label: 'Sydney (AET)', tz: 'Australia/Sydney' },
];

export default function WorkToolkitView({ onSaveToNote }: WorkToolkitViewProps) {
  const { sidebarCollapsed, toggleSidebar, setMobileSidebarOpen } = useUIStore();
  const [activeTool, setActiveTool] = useState<ToolId>('calc');

  // 1. Calculator, Units & Finance
  const [expr, setExpr] = useState('((1250 * 1.18) - 200) / 2');
  const [calcHistory, setCalcHistory] = useState<{ expr: string; result: string }[]>([]);
  const [unitCat, setUnitCat] = useState<UnitCategory>('length');
  const [unitVal, setUnitVal] = useState('10');
  const [unitFrom, setUnitFrom] = useState('km');
  const [unitTo, setUnitTo] = useState('mi');
  const [loanPrincipal, setLoanPrincipal] = useState('500000');
  const [loanRate, setLoanRate] = useState('9.5');
  const [loanMonths, setLoanMonths] = useState('36');

  // 2. Text Lab & Diff
  const [textA, setTextA] = useState('Line one\nLine two\nLine three');
  const [textB, setTextB] = useState('Line one\nLine 2 updated\nLine three\nLine four');
  const [regexFind, setRegexFind] = useState('');
  const [regexReplace, setRegexReplace] = useState('');

  // 3. Dev Formatter
  const [devInput, setDevInput] = useState('{"app":"Daily Notes OS","ready":true,"tools":8}');
  const [devOutput, setDevOutput] = useState('');
  const [devError, setDevError] = useState('');

  // 4. World Clock
  const [clockNow, setClockNow] = useState(() => new Date());
  const [meetingUtcHour, setMeetingUtcHour] = useState(14);

  // 5. Security
  const [pwLength, setPwLength] = useState(18);
  const [pwUpper, setPwUpper] = useState(true);
  const [pwLower, setPwLower] = useState(true);
  const [pwDigits, setPwDigits] = useState(true);
  const [pwSymbols, setPwSymbols] = useState(true);
  const [generatedPw, setGeneratedPw] = useState(() =>
    generateSecurePassword({
      length: 18,
      upper: true,
      lower: true,
      digits: true,
      symbols: true,
    })
  );
  const [uuids, setUuids] = useState<string[]>(() => [generateUuid()]);
  const [hashInput, setHashInput] = useState('daily-notes');
  const [hashOutput, setHashOutput] = useState('');

  // 6. Color Studio
  const [fgColor, setFgColor] = useState('#4f46e5');
  const [bgColor, setBgColor] = useState('#ffffff');

  // 7. Ambient Audio
  const [audioState, setAudioState] = useState<AmbientAudioState>(() =>
    ambientAudio.getState()
  );

  // 8. Decision Matrix
  const [decisionTitle, setDecisionTitle] = useState('Choose Cloud Architecture');
  const [criteria, setCriteria] = useState([
    { id: 'c1', name: 'Monthly Cost', weight: 5 },
    { id: 'c2', name: 'Performance & Speed', weight: 4 },
    { id: 'c3', name: 'Simplicity', weight: 3 },
  ]);
  const [options, setOptions] = useState([
    { id: 'o1', name: 'Cloudflare Workers + D1', scores: { c1: 5, c2: 5, c3: 4 } as Record<string, number> },
    { id: 'o2', name: 'Traditional VPS Server', scores: { c1: 3, c2: 4, c3: 2 } as Record<string, number> },
  ]);
  const [newCritName, setNewCritName] = useState('');
  const [newOptName, setNewOptName] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return ambientAudio.subscribe(() => setAudioState(ambientAudio.getState()));
  }, []);

  const evalCalc = useMemo(() => {
    try {
      const val = evaluateMathExpression(expr);
      return { ok: true as const, value: String(Math.round(val * 1e8) / 1e8) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Error' };
    }
  }, [expr]);

  const unitConverted = useMemo(() => {
    const v = parseFloat(unitVal);
    if (Number.isNaN(v)) return '0';
    return String(Math.round(convertUnit(v, unitFrom, unitTo, unitCat) * 1e6) / 1e6);
  }, [unitVal, unitFrom, unitTo, unitCat]);

  const emiStats = useMemo(() => {
    const p = parseFloat(loanPrincipal) || 0;
    const annual = parseFloat(loanRate) || 0;
    const n = parseInt(loanMonths, 10) || 1;
    const r = annual / 12 / 100;
    if (p <= 0 || n <= 0) return { emi: 0, total: 0, interest: 0 };
    if (r === 0) return { emi: p / n, total: p, interest: 0 };
    const factor = Math.pow(1 + r, n);
    const emi = (p * r * factor) / (factor - 1);
    const total = emi * n;
    return { emi, total, interest: total - p };
  }, [loanPrincipal, loanRate, loanMonths]);

  const diffLines = useMemo(() => computeLineDiff(textA, textB), [textA, textB]);

  const colorDetails = useMemo(() => {
    const rgb = hexToRgb(fgColor) ?? { r: 79, g: 70, b: 229 };
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const ratio = contrastRatio(fgColor, bgColor);
    return { rgb, hsl, ratio };
  }, [fgColor, bgColor]);

  const decisionRanked = useMemo(() => {
    const totalWeight = criteria.reduce((acc, c) => acc + c.weight, 0) || 1;
    return options
      .map((opt) => {
        const weighted = criteria.reduce(
          (acc, c) => acc + (opt.scores[c.id] ?? 3) * c.weight,
          0
        );
        return {
          ...opt,
          score: Math.round((weighted / (totalWeight * 5)) * 100),
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [criteria, options]);

  const runDevOp = (fn: () => string) => {
    try {
      setDevError('');
      setDevOutput(fn());
    } catch (e) {
      setDevError(e instanceof Error ? e.message : 'Conversion error');
    }
  };

  const decodeJwt = (token: string): string => {
    const parts = token.trim().split('.');
    if (parts.length < 2) throw new Error('Invalid JWT format (needs header.payload)');
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = decodeURIComponent(escape(atob(b64)));
    return JSON.stringify(JSON.parse(jsonStr), null, 2);
  };

  const toolNav: { id: ToolId; label: string; icon: React.ReactNode }[] = [
    { id: 'calc', label: 'Calc & Finance', icon: <CalculatorIcon size={14} /> },
    { id: 'text', label: 'Text Lab & Diff', icon: <FileTextIcon size={14} /> },
    { id: 'dev', label: 'JSON & Dev Tools', icon: <CodeIcon size={14} /> },
    { id: 'clock', label: 'World Clock', icon: <ClockIcon size={14} /> },
    { id: 'security', label: 'Passwords & Hash', icon: <ShieldIcon size={14} /> },
    { id: 'color', label: 'Color & WCAG', icon: <PaletteIcon size={14} /> },
    { id: 'audio', label: 'Focus Audio', icon: <HeadphonesIcon size={14} /> },
    { id: 'decision', label: 'Decision Matrix', icon: <ScaleIcon size={14} /> },
  ];

  return (
    <div className="flex-1 h-full flex flex-col bg-[#f7f8fa] dark:bg-[#0f1117] overflow-hidden">
      {/* Header */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/90 dark:bg-[#13151d]/90 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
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
          <WrenchIcon size={16} className="text-sky-500 shrink-0" />
          <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            Work Toolkit (8-in-1 Utilities)
          </h1>
        </div>
        <ToolGuideButton
          guideId={`toolkit-${activeTool}`}
          label="Tool Guide & Example"
        />
      </header>

      {/* Tool Tabs */}
      <div className="px-4 sm:px-6 py-2.5 bg-white/60 dark:bg-[#13151d]/60 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
        {toolNav.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTool(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
              activeTool === t.id
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white dark:bg-[#161922] border border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-400'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tool Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-5xl mx-auto">
          {activeTool === 'calc' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Expression Calculator */}
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Smart Expression Calculator
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      if (evalCalc.ok) {
                        void onSaveToNote(
                          `Calculation · ${expr}`,
                          `**Expression**: \`${expr}\`\n**Result**: \`${evalCalc.value}\``,
                          '🧮'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px]"
                  >
                    <SaveIcon size={11} />
                    <span>Save</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && evalCalc.ok) {
                      setCalcHistory((h) => [
                        { expr, result: evalCalc.value },
                        ...h.slice(0, 7),
                      ]);
                    }
                  }}
                  placeholder="Try sqrt(144) + 25 * 1.18 or pow(2, 10)"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-sm font-mono"
                />
                <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 flex items-center justify-between">
                  <span className="text-xs text-zinc-500">Result (Enter to log)</span>
                  <span className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400">
                    {evalCalc.ok ? evalCalc.value : evalCalc.error}
                  </span>
                </div>
                {calcHistory.length > 0 && (
                  <div className="space-y-1 text-xs font-mono">
                    {calcHistory.map((item, idx) => (
                      <div
                        key={idx}
                        onClick={() => setExpr(item.expr)}
                        className="flex justify-between px-2 py-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer text-zinc-500"
                      >
                        <span className="truncate">{item.expr}</span>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                          = {item.result}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Unit Converter */}
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Unit Converter
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(['length', 'weight', 'temp', 'data', 'time'] as UnitCategory[]).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setUnitCat(cat);
                          const u = getUnitsForCategory(cat);
                          setUnitFrom(u[0]);
                          setUnitTo(u[1] ?? u[0]);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs capitalize ${
                          unitCat === cat
                            ? 'bg-indigo-600 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={unitVal}
                    onChange={(e) => setUnitVal(e.target.value)}
                    className="col-span-2 sm:col-span-1 min-w-0 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-sm font-mono"
                  />
                  <select
                    value={unitFrom}
                    onChange={(e) => setUnitFrom(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
                  >
                    {getUnitsForCategory(unitCat).map((u) => (
                      <option key={u} value={u}>
                        From: {u}
                      </option>
                    ))}
                  </select>
                  <select
                    value={unitTo}
                    onChange={(e) => setUnitTo(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-xs"
                  >
                    {getUnitsForCategory(unitCat).map((u) => (
                      <option key={u} value={u}>
                        To: {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 text-sm font-mono font-bold text-emerald-700 dark:text-emerald-300">
                  {unitVal} {unitFrom} = {unitConverted} {unitTo}
                </div>
              </div>

              {/* EMI / Loan Calculator */}
              <div className="lg:col-span-2 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Loan / EMI &amp; Interest Calculator
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveToNote(
                        'EMI Financial Calculation',
                        `- **Principal**: ${loanPrincipal}\n- **Rate**: ${loanRate}% p.a.\n- **Tenure**: ${loanMonths} months\n- **Monthly EMI**: ${emiStats.emi.toFixed(
                          2
                        )}\n- **Total Interest**: ${emiStats.interest.toFixed(
                          2
                        )}\n- **Total Payable**: ${emiStats.total.toFixed(2)}`,
                        '💰'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px]"
                  >
                    <SaveIcon size={11} />
                    <span>Save to Note</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-zinc-500">Principal Amount</span>
                    <input
                      type="number"
                      value={loanPrincipal}
                      onChange={(e) => setLoanPrincipal(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-500">Annual Interest (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={loanRate}
                      onChange={(e) => setLoanRate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-500">Tenure (Months)</span>
                    <input
                      type="number"
                      value={loanMonths}
                      onChange={(e) => setLoanMonths(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117]">
                    <div className="text-[11px] text-zinc-400">Monthly EMI</div>
                    <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {emiStats.emi.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117]">
                    <div className="text-[11px] text-zinc-400">Total Interest</div>
                    <div className="text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {emiStats.interest.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117]">
                    <div className="text-[11px] text-zinc-400">Total Payment</div>
                    <div className="text-lg font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {emiStats.total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTool === 'text' && (
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Text Transformer &amp; Side-by-Side Diff
                </h2>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setTextA((s) => s.toUpperCase())}
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800"
                  >
                    UPPER
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextA((s) => s.toLowerCase())}
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800"
                  >
                    lower
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTextA((s) =>
                        Array.from(new Set(s.split('\n'))).join('\n')
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800"
                  >
                    Dedupe Lines
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTextA((s) => s.split('\n').sort().join('\n'))
                    }
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800"
                  >
                    Sort A–Z
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSaveToNote('Cleaned Text', textA, '✂️')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white"
                  >
                    <SaveIcon size={11} />
                    <span>Save Original</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={regexFind}
                  onChange={(e) => setRegexFind(e.target.value)}
                  placeholder="Regex or text to find..."
                  className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                />
                <input
                  type="text"
                  value={regexReplace}
                  onChange={(e) => setRegexReplace(e.target.value)}
                  placeholder="Replace with..."
                  className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                />
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const re = new RegExp(regexFind, 'g');
                      setTextA((s) => s.replace(re, regexReplace));
                    } catch {
                      toast.error('Invalid regex');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium"
                >
                  Replace All
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-zinc-400 mb-1">
                    Original ({textA.length} chars · {textA.split('\n').length} lines)
                  </div>
                  <textarea
                    value={textA}
                    onChange={(e) => setTextA(e.target.value)}
                    rows={7}
                    className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs font-mono"
                  />
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400 mb-1">
                    Modified ({textB.length} chars · {textB.split('\n').length} lines)
                  </div>
                  <textarea
                    value={textB}
                    onChange={(e) => setTextB(e.target.value)}
                    rows={7}
                    className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs font-mono"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0f1117] p-3 font-mono text-xs space-y-0.5 max-h-60 overflow-y-auto">
                {diffLines.map((line, i) => (
                  <div
                    key={i}
                    className={`px-2 py-0.5 rounded ${
                      line.type === 'added'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : line.type === 'removed'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <span className="inline-block w-4 select-none">
                      {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                    </span>
                    {line.text || ' '}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTool === 'dev' && (
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => runDevOp(() => JSON.stringify(JSON.parse(devInput), null, 2))}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                >
                  Pretty JSON
                </button>
                <button
                  type="button"
                  onClick={() => runDevOp(() => JSON.stringify(JSON.parse(devInput)))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
                >
                  Minify JSON
                </button>
                <button
                  type="button"
                  onClick={() => runDevOp(() => csvToJson(devInput))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
                >
                  CSV → JSON
                </button>
                <button
                  type="button"
                  onClick={() => runDevOp(() => jsonToCsv(devInput))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
                >
                  JSON → CSV
                </button>
                <button
                  type="button"
                  onClick={() => runDevOp(() => btoa(unescape(encodeURIComponent(devInput))))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
                >
                  Base64 Encode
                </button>
                <button
                  type="button"
                  onClick={() => runDevOp(() => decodeURIComponent(escape(atob(devInput.trim()))))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
                >
                  Base64 Decode
                </button>
                <button
                  type="button"
                  onClick={() => runDevOp(() => decodeJwt(devInput))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
                >
                  Inspect JWT
                </button>
              </div>

              {devError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs">
                  {devError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <textarea
                  value={devInput}
                  onChange={(e) => setDevInput(e.target.value)}
                  rows={12}
                  placeholder="Paste JSON, CSV, Base64, or JWT..."
                  className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs font-mono"
                />
                <div className="flex flex-col gap-2">
                  <textarea
                    value={devOutput}
                    readOnly
                    rows={12}
                    placeholder="Output appears here..."
                    className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs font-mono"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(devOutput);
                        toast.success('Copied');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs"
                    >
                      <CopyIcon size={12} />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onSaveToNote(
                          'Formatted Output',
                          `\`\`\`\n${devOutput || devInput}\n\`\`\``,
                          '💻'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs"
                    >
                      <SaveIcon size={12} />
                      <span>Save to Note</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTool === 'clock' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Meeting Timezone Planner
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Slide UTC hour ({String(meetingUtcHour).padStart(2, '0')}:00 UTC) to coordinate global meetings
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const refDate = new Date();
                      refDate.setUTCHours(meetingUtcHour, 0, 0, 0);
                      const lines = WORLD_ZONES.map(
                        (z) =>
                          `- **${z.label}**: ${refDate.toLocaleTimeString([], {
                            timeZone: z.tz,
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                      );
                      void onSaveToNote(
                        `Meeting Schedule (${String(meetingUtcHour).padStart(2, '0')}:00 UTC)`,
                        `# Global Meeting Times\n\n${lines.join('\n')}`,
                        '🌍'
                      );
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                  >
                    <SaveIcon size={12} />
                    <span>Save Schedule</span>
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23}
                  value={meetingUtcHour}
                  onChange={(e) => setMeetingUtcHour(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {WORLD_ZONES.map((z) => {
                  const refDate = new Date(clockNow);
                  refDate.setUTCHours(meetingUtcHour, 0, 0, 0);
                  return (
                    <div
                      key={z.tz}
                      className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-4 space-y-1"
                    >
                      <div className="text-xs font-medium text-zinc-500">{z.label}</div>
                      <div className="text-lg font-mono font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                        {clockNow.toLocaleTimeString([], {
                          timeZone: z.tz,
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </div>
                      <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                        Planned slot:{' '}
                        {refDate.toLocaleTimeString([], {
                          timeZone: z.tz,
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTool === 'security' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Cryptographic Password Generator
                </h2>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <code className="text-sm font-mono break-all text-indigo-600 dark:text-indigo-400">
                    {generatedPw}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(generatedPw);
                      toast.success('Copied password');
                    }}
                    className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 shrink-0"
                  >
                    <CopyIcon size={14} />
                  </button>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span>Length: {pwLength}</span>
                  <input
                    type="range"
                    min={8}
                    max={48}
                    value={pwLength}
                    onChange={(e) => setPwLength(Number(e.target.value))}
                    className="flex-1 accent-indigo-600"
                  />
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  {[
                    ['A-Z', pwUpper, setPwUpper],
                    ['a-z', pwLower, setPwLower],
                    ['0-9', pwDigits, setPwDigits],
                    ['!@#', pwSymbols, setPwSymbols],
                  ].map(([lbl, checked, setter]) => (
                    <label key={lbl as string} className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={checked as boolean}
                        onChange={(e) =>
                          (setter as React.Dispatch<React.SetStateAction<boolean>>)(
                            e.target.checked
                          )
                        }
                      />
                      <span>{lbl as string}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGeneratedPw(
                      generateSecurePassword({
                        length: pwLength,
                        upper: pwUpper,
                        lower: pwLower,
                        digits: pwDigits,
                        symbols: pwSymbols,
                      })
                    )
                  }
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  Generate New Password
                </button>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      UUID v4 Generator
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        setUuids(Array.from({ length: 5 }, () => generateUuid()))
                      }
                      className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs"
                    >
                      Generate 5
                    </button>
                  </div>
                  <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-[#0f1117] font-mono text-[11px] space-y-1">
                    {uuids.map((u) => (
                      <div key={u} className="flex justify-between items-center">
                        <span>{u}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(u);
                            toast.success('UUID copied');
                          }}
                          className="text-zinc-400 hover:text-indigo-500"
                        >
                          <CopyIcon size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    SHA-256 Digest
                  </h2>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={hashInput}
                      onChange={(e) => setHashInput(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117] text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => setHashOutput(await sha256Hex(hashInput))}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                    >
                      Hash
                    </button>
                  </div>
                  {hashOutput && (
                    <div className="p-2 rounded-lg bg-zinc-50 dark:bg-[#0f1117] text-[10px] font-mono break-all text-emerald-600 dark:text-emerald-400">
                      {hashOutput}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTool === 'color' && (
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Color &amp; WCAG Contrast Studio
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    void onSaveToNote(
                      `Color Palette · ${fgColor}`,
                      `- **Foreground**: \`${fgColor}\`\n- **Background**: \`${bgColor}\`\n- **RGB**: \`rgb(${colorDetails.rgb.r}, ${colorDetails.rgb.g}, ${colorDetails.rgb.b})\`\n- **HSL**: \`hsl(${colorDetails.hsl.h}, ${colorDetails.hsl.s}%, ${colorDetails.hsl.l}%)\`\n- **WCAG Contrast**: ${colorDetails.ratio.toFixed(
                        2
                      )}:1`,
                      '🎨'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs"
                >
                  <SaveIcon size={12} />
                  <span>Save Palette</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-3 text-xs">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2">
                      <span>Foreground</span>
                      <input
                        type="color"
                        value={fgColor}
                        onChange={(e) => setFgColor(e.target.value)}
                      />
                      <span className="font-mono">{fgColor}</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <span>Background</span>
                      <input
                        type="color"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                      />
                      <span className="font-mono">{bgColor}</span>
                    </label>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#0f1117] font-mono space-y-1">
                    <div>
                      RGB: rgb({colorDetails.rgb.r}, {colorDetails.rgb.g},{' '}
                      {colorDetails.rgb.b})
                    </div>
                    <div>
                      HSL: hsl({colorDetails.hsl.h}, {colorDetails.hsl.s}%,{' '}
                      {colorDetails.hsl.l}%)
                    </div>
                    <div>
                      Contrast Ratio: <strong>{colorDetails.ratio.toFixed(2)}:1</strong> (
                      {colorDetails.ratio >= 7
                        ? 'AAA Pass'
                        : colorDetails.ratio >= 4.5
                        ? 'AA Pass'
                        : 'Low Contrast'}
                      )
                    </div>
                  </div>
                </div>
                <div
                  style={{ backgroundColor: bgColor, color: fgColor }}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-700 p-6 flex flex-col justify-center items-center text-center"
                >
                  <div className="text-lg font-bold">Live Contrast Preview</div>
                  <div className="text-xs mt-1">
                    The quick brown fox jumps over the lazy dog.
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTool === 'audio' && (
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Ambient Focus Soundscape Mixer
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Procedural Web Audio soundscapes — keeps playing while you work across tabs
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => ambientAudio.toggle()}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white ${
                    audioState.playing ? 'bg-emerald-600' : 'bg-indigo-600'
                  }`}
                >
                  {audioState.playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                  <span>{audioState.playing ? 'Pause Soundscape' : 'Play Soundscape'}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['deep-work', '💻 Deep Coding'],
                    ['rainy-cafe', '☕ Rainy Cafe'],
                    ['zen-focus', '🧘 Zen Alpha Drone'],
                    ['quiet-rain', '🌧️ Soft Rain'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => ambientAudio.applyPreset(id)}
                    className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 text-xs font-medium"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(
                  [
                    ['rain', '🌧️ Rainfall'],
                    ['brown', '🌊 Warm Brown Noise'],
                    ['binaural', '🎧 10Hz Alpha Focus Drone'],
                    ['cafe', '☕ Cafe Ambience'],
                  ] as [AmbientChannel, string][]
                ).map(([ch, label]) => (
                  <div
                    key={ch}
                    className="p-4 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800 space-y-2"
                  >
                    <div className="flex justify-between text-xs font-medium">
                      <span>{label}</span>
                      <span className="tabular-nums text-zinc-400">
                        {Math.round(audioState.volumes[ch] * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audioState.volumes[ch] * 100)}
                      onChange={(e) =>
                        ambientAudio.setChannelVolume(ch, Number(e.target.value) / 100)
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTool === 'decision' && (
            <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#161922] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={decisionTitle}
                  onChange={(e) => setDecisionTitle(e.target.value)}
                  className="text-sm font-semibold bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none text-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    const md = decisionRanked
                      .map((o, i) => `${i + 1}. **${o.name}** — Score: ${o.score}/100`)
                      .join('\n');
                    void onSaveToNote(
                      `Decision · ${decisionTitle}`,
                      `# ${decisionTitle}\n\n${md}`,
                      '⚖️'
                    );
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                >
                  <SaveIcon size={12} />
                  <span>Save Decision to Note</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  value={newCritName}
                  onChange={(e) => setNewCritName(e.target.value)}
                  placeholder="Add criterion..."
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCritName.trim()) return;
                    setCriteria((c) => [
                      ...c,
                      { id: `c-${Date.now()}`, name: newCritName.trim(), weight: 3 },
                    ]);
                    setNewCritName('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800"
                >
                  <PlusIcon size={12} />
                  <span>Criterion</span>
                </button>
                <input
                  type="text"
                  value={newOptName}
                  onChange={(e) => setNewOptName(e.target.value)}
                  placeholder="Add option..."
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newOptName.trim()) return;
                    setOptions((o) => [
                      ...o,
                      { id: `o-${Date.now()}`, name: newOptName.trim(), scores: {} },
                    ]);
                    setNewOptName('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800"
                >
                  <PlusIcon size={12} />
                  <span>Option</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                      <th className="text-left py-2 pr-3">Criterion (Weight 1–5)</th>
                      {options.map((opt) => (
                        <th key={opt.id} className="px-2 py-2 text-center">
                          <div className="inline-flex items-center gap-1">
                            <span>{opt.name}</span>
                            {options.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setOptions((arr) => arr.filter((x) => x.id !== opt.id))
                                }
                                className="text-zinc-400 hover:text-rose-500"
                              >
                                <TrashIcon size={11} />
                              </button>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {criteria.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{c.name}</span>
                            <select
                              value={c.weight}
                              onChange={(e) =>
                                setCriteria((arr) =>
                                  arr.map((x) =>
                                    x.id === c.id
                                      ? { ...x, weight: Number(e.target.value) }
                                      : x
                                  )
                                )
                              }
                              className="px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent text-[11px]"
                            >
                              {[1, 2, 3, 4, 5].map((w) => (
                                <option key={w} value={w}>
                                  W:{w}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        {options.map((opt) => (
                          <td key={opt.id} className="px-2 py-2 text-center">
                            <input
                              type="number"
                              min={1}
                              max={5}
                              value={opt.scores[c.id] ?? 3}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(5, Number(e.target.value) || 1));
                                setOptions((arr) =>
                                  arr.map((x) =>
                                    x.id === opt.id
                                      ? { ...x, scores: { ...x.scores, [c.id]: val } }
                                      : x
                                  )
                                );
                              }}
                              className="w-14 text-center px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0f1117]"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2 pt-2">
                {decisionRanked.map((opt, idx) => (
                  <div key={opt.id} className="space-y-1 text-xs">
                    <div className="flex justify-between font-medium">
                      <span>
                        {idx === 0 ? '🏆 ' : ''}
                        {opt.name}
                      </span>
                      <span className="tabular-nums">{opt.score}/100</span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          idx === 0 ? 'bg-emerald-500' : 'bg-indigo-500'
                        }`}
                        style={{ width: `${opt.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
