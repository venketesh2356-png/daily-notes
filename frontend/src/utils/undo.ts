interface Item {
  id: string;
}

/** Put a deleted item back where it was, unless it is already there. */
export function putBack<T extends Item>(list: readonly T[], item: T, index: number): T[] {
  if (list.some((x) => x.id === item.id)) return [...list];
  const at = Math.min(Math.max(index, 0), list.length);
  return [...list.slice(0, at), item, ...list.slice(at)];
}

/** Put a cleared drawing back underneath anything drawn since. */
export function putBackUnder<T extends Item>(
  since: readonly T[],
  cleared: readonly T[]
): T[] {
  const ids = new Set(cleared.map((x) => x.id));
  return [...cleared, ...since.filter((x) => !ids.has(x.id))];
}
