// Safe recursive-descent math expression evaluator (no eval/Function)
export function evaluateMathExpression(raw: string): number {
  const input = raw.trim();
  if (!input) throw new Error('Enter an expression');

  type Token =
    | { kind: 'num'; val: number }
    | { kind: 'id'; val: string }
    | { kind: 'op'; val: string }
    | { kind: 'paren'; val: '(' | ')' }
    | { kind: 'comma' };

  const tokens: Token[] = [];
  // For each open bracket: do commas separate values, as in max(1,200)?
  const commaSeparates: boolean[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      // 1,000 or 1,00,000
      const grouped = /^\d{1,3}(?:,\d{2,3})*,\d{3}(?![\d,])(?:\.\d+)?/.exec(input.slice(i));
      if (grouped && !commaSeparates.at(-1)) {
        tokens.push({ kind: 'num', val: Number(grouped[0].replaceAll(',', '')) });
        i += grouped[0].length;
        continue;
      }
      let numStr = '';
      while (i < input.length && /[0-9.]/.test(input[i])) {
        numStr += input[i++];
      }
      const val = Number(numStr);
      if (Number.isNaN(val)) throw new Error(`Invalid number: ${numStr}`);
      tokens.push({ kind: 'num', val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        id += input[i++];
      }
      tokens.push({ kind: 'id', val: id.toLowerCase() });
      continue;
    }
    if ('+-*/^%'.includes(ch)) {
      tokens.push({ kind: 'op', val: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      if (ch === '(') {
        const before = tokens.at(-1);
        commaSeparates.push(
          before?.kind === 'id' && ['pow', 'min', 'max'].includes(before.val)
        );
      } else {
        commaSeparates.pop();
      }
      tokens.push({ kind: 'paren', val: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma' });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}"`);
  }

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];
  const isOp = (t: Token | undefined, ...ops: string[]): boolean =>
    t?.kind === 'op' && ops.includes(t.val);
  const isParen = (t: Token | undefined, p: '(' | ')'): boolean =>
    t?.kind === 'paren' && t.val === p;

  // % is "percent" at the end of a value (10%), and "remainder" between two (7 % 3).
  const isPercentSign = (): boolean => {
    if (!isOp(peek(), '%')) return false;
    const next = tokens[pos + 1];
    return !next || next.kind === 'op' || next.kind === 'comma' || isParen(next, ')');
  };
  let lastPercent = { start: -1, end: -1 };

  const parseExpr = (): number => {
    let left = parseTerm();
    while (isOp(peek(), '+', '-')) {
      const tok = consume();
      const op = tok.kind === 'op' ? tok.val : '+';
      const start = pos;
      let right = parseTerm();
      // 200 + 10% adds 10% of 200.
      if (lastPercent.start === start && lastPercent.end === pos) right *= left;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (isOp(peek(), '*', '/', '%')) {
      const tok = consume();
      const op = tok.kind === 'op' ? tok.val : '*';
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero');
        left %= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (isOp(peek(), '^')) {
      consume();
      return Math.pow(base, parsePower());
    }
    return base;
  };

  const parseUnary = (): number => {
    const start = pos;
    if (isOp(peek(), '-', '+')) {
      const minus = isOp(consume(), '-');
      const val = parseUnary();
      if (lastPercent.end === pos) lastPercent = { start, end: pos };
      return minus ? -val : val;
    }
    let val = parsePrimary();
    while (isPercentSign()) {
      consume();
      val /= 100;
      lastPercent = { start, end: pos };
    }
    return val;
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.kind === 'num') {
      consume();
      return tok.val;
    }
    if (isParen(tok, '(')) {
      consume();
      const val = parseExpr();
      if (!isParen(peek(), ')')) {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return val;
    }
    if (tok.kind === 'id') {
      consume();
      if (isParen(peek(), '(')) {
        consume();
        const args: number[] = [];
        if (!isParen(peek(), ')')) {
          args.push(parseExpr());
          while (peek()?.kind === 'comma') {
            consume();
            args.push(parseExpr());
          }
        }
        if (!isParen(peek(), ')')) {
          throw new Error('Missing closing parenthesis in function call');
        }
        consume();
        const [a = 0, b = 0] = args;
        switch (tok.val) {
          case 'sqrt':
            return Math.sqrt(a);
          case 'abs':
            return Math.abs(a);
          case 'sin':
            return Math.sin(a);
          case 'cos':
            return Math.cos(a);
          case 'tan':
            return Math.tan(a);
          case 'log':
            return Math.log10(a);
          case 'ln':
            return Math.log(a);
          case 'round':
            return Math.round(a);
          case 'floor':
            return Math.floor(a);
          case 'ceil':
            return Math.ceil(a);
          case 'pow':
            return Math.pow(a, b);
          case 'min':
            return Math.min(...args);
          case 'max':
            return Math.max(...args);
          default:
            throw new Error(`Unknown function "${tok.val}"`);
        }
      }
      if (tok.val === 'pi') return Math.PI;
      if (tok.val === 'e') return Math.E;
      throw new Error(`Unknown identifier "${tok.val}"`);
    }
    throw new Error('Unexpected token');
  };

  const result = parseExpr();
  if (pos < tokens.length) throw new Error('Unexpected trailing input');
  if (!Number.isFinite(result)) throw new Error('Result is not finite');
  return result;
}

export type UnitCategory = 'length' | 'weight' | 'temp' | 'data' | 'time';

const UNIT_FACTORS: Record<Exclude<UnitCategory, 'temp'>, Record<string, number>> = {
  length: {
    m: 1,
    km: 1000,
    cm: 0.01,
    mm: 0.001,
    mi: 1609.344,
    yd: 0.9144,
    ft: 0.3048,
    in: 0.0254,
  },
  weight: {
    kg: 1,
    g: 0.001,
    mg: 0.000001,
    lb: 0.45359237,
    oz: 0.028349523,
    t: 1000,
  },
  data: {
    B: 1,
    KB: 1024,
    MB: 1024 ** 2,
    GB: 1024 ** 3,
    TB: 1024 ** 4,
  },
  time: {
    s: 1,
    min: 60,
    hr: 3600,
    day: 86400,
    week: 604800,
  },
};

export function getUnitsForCategory(category: UnitCategory): string[] {
  if (category === 'temp') return ['C', 'F', 'K'];
  return Object.keys(UNIT_FACTORS[category]);
}

export function convertUnit(
  value: number,
  from: string,
  to: string,
  category: UnitCategory
): number {
  if (Number.isNaN(value)) return 0;
  if (category === 'temp') {
    let celsius = value;
    if (from === 'F') celsius = (value - 32) * (5 / 9);
    else if (from === 'K') celsius = value - 273.15;

    if (to === 'C') return celsius;
    if (to === 'F') return celsius * (9 / 5) + 32;
    return celsius + 273.15;
  }
  const table = UNIT_FACTORS[category];
  const base = value * (table[from] ?? 1);
  return base / (table[to] ?? 1);
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
}

export function computeLineDiff(leftText: string, rightText: string): DiffLine[] {
  const a = leftText.split('\n');
  const b = rightText.split('\n');
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const res: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      res.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      res.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      res.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) res.push({ type: 'removed', text: a[i++] });
  while (j < n) res.push({ type: 'added', text: b[j++] });
  return res;
}

export function csvToJson(csvText: string): string {
  const lines = csvText
    .trim()
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return '[]';

  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const cols = splitRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h || `col_${idx + 1}`] = cols[idx] ?? '';
    });
    return obj;
  });
  return JSON.stringify(rows, null, 2);
}

export function jsonToCsv(jsonStr: string): string {
  const parsed = JSON.parse(jsonStr) as unknown;
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Provide a non-empty JSON array of objects');
  }
  const keys = Array.from(
    new Set(
      parsed.flatMap((item) =>
        item && typeof item === 'object' ? Object.keys(item as Record<string, unknown>) : []
      )
    )
  );
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const header = keys.map(esc).join(',');
  const body = parsed.map((row) =>
    keys
      .map((k) =>
        esc(row && typeof row === 'object' ? (row as Record<string, unknown>)[k] : '')
      )
      .join(',')
  );
  return [header, ...body].join('\n');
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return {
    h: Math.round(h * 60),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function contrastRatio(hex1: string, hex2: string): number {
  const c1 = hexToRgb(hex1);
  const c2 = hexToRgb(hex2);
  if (!c1 || !c2) return 1;
  const lum = (c: { r: number; g: number; b: number }) => {
    const arr = [c.r, c.g, c.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * arr[0] + 0.7152 * arr[1] + 0.0722 * arr[2];
  };
  const l1 = lum(c1);
  const l2 = lum(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function generateSecurePassword(opts: {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
}): string {
  let pool = '';
  if (opts.upper) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (opts.lower) pool += 'abcdefghijklmnopqrstuvwxyz';
  if (opts.digits) pool += '0123456789';
  if (opts.symbols) pool += '!@#$%^&*()-_=+[]{}';
  if (!pool) pool = 'abcdefghijklmnopqrstuvwxyz0123456789';

  const arr = new Uint32Array(opts.length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => pool[n % pool.length]).join('');
}

export function generateUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
