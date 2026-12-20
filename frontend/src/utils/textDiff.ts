export interface DiffLine {
  type: 'equal' | 'added' | 'removed';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffResult {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
}

const MAX_LCS_CELLS = 250_000;

function splitLines(text: string): string[] {
  if (!text) return [];
  return text.split(/\r?\n/);
}

/**
 * Pure zero-dependency line-by-line diff engine comparing oldText -> newText.
 * Uses prefix/suffix trimming + bounded LCS DP to stay fast even on large notes.
 */
export function computeLineDiff(oldText: string, newText: string): DiffResult {
  if (oldText === newText) {
    const same = splitLines(oldText);
    return {
      lines: same.map((text, idx) => ({
        type: 'equal',
        text,
        oldLine: idx + 1,
        newLine: idx + 1,
      })),
      addedCount: 0,
      removedCount: 0,
      unchangedCount: same.length,
    };
  }

  const a = splitLines(oldText);
  const b = splitLines(newText);

  // Trim common prefix
  let prefix = 0;
  const maxPrefix = Math.min(a.length, b.length);
  while (prefix < maxPrefix && a[prefix] === b[prefix]) {
    prefix += 1;
  }

  // Trim common suffix
  let suffix = 0;
  const maxSuffix = Math.min(a.length - prefix, b.length - prefix);
  while (
    suffix < maxSuffix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const lines: DiffLine[] = [];
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  for (let i = 0; i < prefix; i++) {
    lines.push({
      type: 'equal',
      text: a[i],
      oldLine: i + 1,
      newLine: i + 1,
    });
    unchangedCount += 1;
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);
  const m = midA.length;
  const n = midB.length;

  if (m === 0) {
    for (let j = 0; j < n; j++) {
      lines.push({
        type: 'added',
        text: midB[j],
        newLine: prefix + j + 1,
      });
      addedCount += 1;
    }
  } else if (n === 0) {
    for (let i = 0; i < m; i++) {
      lines.push({
        type: 'removed',
        text: midA[i],
        oldLine: prefix + i + 1,
      });
      removedCount += 1;
    }
  } else if (m * n <= MAX_LCS_CELLS) {
    const cols = n + 1;
    const dp = new Int32Array((m + 1) * cols);

    for (let i = m - 1; i >= 0; i--) {
      const rowOffset = i * cols;
      const nextRowOffset = (i + 1) * cols;
      const aLine = midA[i];
      for (let j = n - 1; j >= 0; j--) {
        if (aLine === midB[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        lines.push({
          type: 'equal',
          text: midA[i],
          oldLine: prefix + i + 1,
          newLine: prefix + j + 1,
        });
        unchangedCount += 1;
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        lines.push({
          type: 'removed',
          text: midA[i],
          oldLine: prefix + i + 1,
        });
        removedCount += 1;
        i += 1;
      } else {
        lines.push({
          type: 'added',
          text: midB[j],
          newLine: prefix + j + 1,
        });
        addedCount += 1;
        j += 1;
      }
    }

    while (i < m) {
      lines.push({
        type: 'removed',
        text: midA[i],
        oldLine: prefix + i + 1,
      });
      removedCount += 1;
      i += 1;
    }

    while (j < n) {
      lines.push({
        type: 'added',
        text: midB[j],
        newLine: prefix + j + 1,
      });
      addedCount += 1;
      j += 1;
    }
  } else {
    // Fallback for very large changed regions to keep UI responsive
    for (let i = 0; i < m; i++) {
      lines.push({
        type: 'removed',
        text: midA[i],
        oldLine: prefix + i + 1,
      });
      removedCount += 1;
    }
    for (let j = 0; j < n; j++) {
      lines.push({
        type: 'added',
        text: midB[j],
        newLine: prefix + j + 1,
      });
      addedCount += 1;
    }
  }

  const suffixOldStart = a.length - suffix;
  const suffixNewStart = b.length - suffix;
  for (let k = 0; k < suffix; k++) {
    lines.push({
      type: 'equal',
      text: a[suffixOldStart + k],
      oldLine: suffixOldStart + k + 1,
      newLine: suffixNewStart + k + 1,
    });
    unchangedCount += 1;
  }

  return { lines, addedCount, removedCount, unchangedCount };
}

export function collapseEqualContext(
  lines: DiffLine[],
  contextRadius = 2
): Array<DiffLine | { type: 'ellipsis'; hiddenCount: number }> {
  const len = lines.length;
  if (len === 0) return [];

  const keep = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    if (lines[i].type !== 'equal') {
      const start = Math.max(0, i - contextRadius);
      const end = Math.min(len - 1, i + contextRadius);
      for (let k = start; k <= end; k++) {
        keep[k] = 1;
      }
    }
  }

  const result: Array<DiffLine | { type: 'ellipsis'; hiddenCount: number }> = [];
  let hidden = 0;
  for (let i = 0; i < len; i++) {
    if (keep[i]) {
      if (hidden > 0) {
        result.push({ type: 'ellipsis', hiddenCount: hidden });
        hidden = 0;
      }
      result.push(lines[i]);
    } else {
      hidden += 1;
    }
  }

  if (hidden > 0) {
    result.push({ type: 'ellipsis', hiddenCount: hidden });
  }

  return result;
}
