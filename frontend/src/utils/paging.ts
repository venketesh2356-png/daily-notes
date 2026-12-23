/** The most notes the server sends at once. */
export const PAGE_SIZE = 200;
export const ALL_NOTES = Number.POSITIVE_INFINITY;

/** Collect up to `limit` items, one page after another. */
export async function fetchPages<T extends { id: number }>(
  limit: number,
  fetchPage: (page: number, size: number) => Promise<T[]>
): Promise<T[]> {
  if (limit <= PAGE_SIZE) return fetchPage(1, limit);
  // By id, because an item can slip onto the next page while we are reading.
  const found = new Map<number, T>();
  for (let page = 1; (page - 1) * PAGE_SIZE < limit; page++) {
    const items = await fetchPage(page, PAGE_SIZE);
    for (const item of items) if (!found.has(item.id)) found.set(item.id, item);
    if (items.length < PAGE_SIZE) break;
  }
  return [...found.values()].slice(0, limit);
}

/** The newest items first, then the older ones that are not among them. */
export function joinOlder<T extends { id: number }>(
  newest: readonly T[],
  older: readonly T[]
): T[] {
  const ids = new Set(newest.map((x) => x.id));
  return [...newest, ...older.filter((x) => !ids.has(x.id))];
}
