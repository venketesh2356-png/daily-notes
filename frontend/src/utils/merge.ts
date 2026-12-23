// Combines two edited copies of the same data. `base` is the version both started
// from, `mine` is this device's copy and `theirs` is the copy saved elsewhere.

type Json = unknown;
type Dict = Record<string, Json>;

export function sameJson(a: Json, b: Json): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => sameJson(v, b[i]))
    );
  }
  const x = a as Dict;
  const y = b as Dict;
  // A key set to undefined is dropped when saved, so it counts as missing.
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) =>
    sameJson(x[k], y[k])
  );
}

function isDict(v: Json): v is Dict {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

type KeyOf = (item: Json) => string | null;

const idOf: KeyOf = (item) => {
  if (isDict(item)) {
    return typeof item.id === 'string' || typeof item.id === 'number'
      ? `id:${item.id}`
      : null;
  }
  return `${typeof item}:${String(item)}`;
};

/** Index a list by key, or null when its items cannot be told apart. */
function indexBy(list: Json[], keyOf: KeyOf): Map<string, Json> | null {
  const map = new Map<string, Json>();
  for (const item of list) {
    const key = keyOf(item);
    if (key === null || map.has(key)) return null;
    map.set(key, item);
  }
  return map;
}

function mergeLists(base: Json[], mine: Json[], theirs: Json[], keyOf: KeyOf): Json[] {
  const b = indexBy(base, keyOf);
  const m = indexBy(mine, keyOf);
  const t = indexBy(theirs, keyOf);
  if (!b || !m || !t) return mine;

  const result: Json[] = [];
  for (const [key, item] of m) {
    if (t.has(key)) {
      result.push(mergeJson(b.get(key), item, t.get(key)));
    } else if (!b.has(key) || !sameJson(b.get(key), item)) {
      // Added or changed here, so a delete elsewhere does not remove it.
      result.push(item);
    }
  }

  // Bring in what the other device added, or changed after we deleted it.
  const first: Json[] = [];
  const last: Json[] = [];
  let seenShared = false;
  for (const [key, item] of t) {
    if (m.has(key)) {
      seenShared = true;
    } else if (!b.has(key)) {
      (seenShared || m.size === 0 ? last : first).push(item);
    } else if (!sameJson(b.get(key), item)) {
      last.push(item);
    }
  }
  return [...first, ...result, ...last];
}

export function mergeJson(base: Json, mine: Json, theirs: Json): Json {
  if (sameJson(mine, theirs) || sameJson(theirs, base)) return mine;
  if (sameJson(mine, base)) return theirs;
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    return mergeLists(Array.isArray(base) ? base : [], mine, theirs, idOf);
  }
  if (isDict(mine) && isDict(theirs)) {
    const b = isDict(base) ? base : {};
    const out: Dict = {};
    for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const value = mergeJson(b[key], mine[key], theirs[key]);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }
  return mine;
}

export interface TextMerge {
  text: string;
  /** Both sides changed the same lines, so `theirs` is not fully in `text`. */
  overlap: boolean;
}

function changedRegion(base: string[], next: string[]) {
  const max = Math.min(base.length, next.length);
  let start = 0;
  while (start < max && base[start] === next[start]) start++;
  let tail = 0;
  while (
    tail < max - start &&
    base[base.length - 1 - tail] === next[next.length - 1 - tail]
  ) {
    tail++;
  }
  return {
    start,
    end: base.length - tail,
    lines: next.slice(start, next.length - tail),
  };
}

export function mergeText(base: string, mine: string, theirs: string): TextMerge {
  if (mine === theirs || theirs === base) return { text: mine, overlap: false };
  if (mine === base) return { text: theirs, overlap: false };

  const lines = base === '' ? [] : base.split('\n');
  const m = changedRegion(lines, mine === '' ? [] : mine.split('\n'));
  const t = changedRegion(lines, theirs === '' ? [] : theirs.split('\n'));
  const theirsFirst = t.end <= m.start;
  if (!theirsFirst && m.end > t.start) return { text: mine, overlap: true };

  const [a, b] = theirsFirst ? [t, m] : [m, t];
  return {
    text: [
      ...lines.slice(0, a.start),
      ...a.lines,
      ...lines.slice(a.end, b.start),
      ...b.lines,
      ...lines.slice(b.end),
    ].join('\n'),
    overlap: false,
  };
}

/** A single free-text value: keeps both when they cannot be combined. */
export function mergeModule(base: Json, mine: Json, theirs: Json): Json {
  if (typeof mine === 'string' && typeof theirs === 'string') {
    const merged = mergeText(typeof base === 'string' ? base : '', mine, theirs);
    return merged.overlap
      ? `${mine}\n\n--- From another device ---\n${theirs}`
      : merged.text;
  }
  return mergeJson(base, mine, theirs);
}

export interface PlainChecklistItem {
  text: string;
  completed: boolean;
  position?: number;
}

export function plainChecklist(
  items: readonly { text: string; completed: boolean }[] | undefined
): PlainChecklistItem[] {
  return (items ?? [])
    .filter((item) => item.text.trim().length > 0)
    .map((item, position) => ({
      text: item.text.trim(),
      completed: Boolean(item.completed),
      position,
    }));
}

/** Saved checklist items get new ids each time, so they are matched by text. */
export function mergeChecklist(
  base: PlainChecklistItem[],
  mine: PlainChecklistItem[],
  theirs: PlainChecklistItem[]
): PlainChecklistItem[] {
  const strip = (list: PlainChecklistItem[]) => {
    const seen = new Map<string, number>();
    return list.map(({ text, completed }) => {
      const n = (seen.get(text) ?? 0) + 1;
      seen.set(text, n);
      return { id: `${text}#${n}`, text, completed };
    });
  };
  const merged = mergeLists(strip(base), strip(mine), strip(theirs), idOf);
  return plainChecklist(merged as PlainChecklistItem[]);
}
