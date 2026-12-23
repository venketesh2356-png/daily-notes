// Uploaded files are private: the address saved in a note does not open one.
// The API gives out links that do, for a day or two, to the file's owner.

const FILE_LINK =
  /(?:https?:\/\/[^/\s"'()<>]+)?\/api\/uploads\/file\/(\d+\/[a-z0-9._-]*[a-z0-9_-])(\?[^\s"'()<>#]*)?/g;

export type SignFiles = (
  paths: string[]
) => Promise<{ links: Record<string, string>; expiresAt: number }>;

interface Entry {
  /** null when the API gave no link: the file is someone else's, or it could not be reached. */
  url: string | null;
  until: number;
}

const HOUR = 3600_000;
const RETRY_MS = 30_000;
const PER_REQUEST = 200;

export function pathsIn(text: string): string[] {
  if (!text.includes('/api/uploads/file/')) return []; // most notes, some of them long
  return [...new Set([...text.matchAll(FILE_LINK)].map((m) => m[1]))];
}

/** Keeps the links that were given out, and asks for many files at once. */
export function createFileLinks(sign: SignFiles) {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  const waiting = new Set<string>();
  let request: Promise<void> | null = null;

  const isFresh = (path: string) => (entries.get(path)?.until ?? 0) > Date.now();

  async function askForWaiting(): Promise<void> {
    await Promise.resolve(); // let everything on the screen ask first
    while (waiting.size > 0) {
      const paths = [...waiting].slice(0, PER_REQUEST);
      try {
        const { links, expiresAt } = await sign(paths);
        for (const p of paths) entries.set(p, { url: links[p] ?? null, until: expiresAt - HOUR });
      } catch {
        // Keep a link that worked before; try again soon.
        for (const p of paths) {
          entries.set(p, { url: entries.get(p)?.url ?? null, until: Date.now() + RETRY_MS });
        }
        setTimeout(() => {
          if (listeners.size > 0) void load(paths);
        }, RETRY_MS + 100);
      }
      for (const p of paths) waiting.delete(p);
      listeners.forEach((tell) => tell());
    }
  }

  async function load(paths: string[]): Promise<void> {
    for (const p of paths) if (!isFresh(p)) waiting.add(p);
    if (waiting.size === 0) return;
    request ??= askForWaiting().finally(() => {
      request = null;
    });
    await request;
  }

  return {
    subscribe(tell: () => void) {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
    load,
    /** Get new links for files on screen whose links are about to run out. */
    refresh: () => load([...entries.keys()]),
    isKnown: (text: string) => pathsIn(text).every((p) => entries.has(p)),
    /** The text with every link we have in place of the saved address. */
    apply(text: string): string {
      if (!text.includes('/api/uploads/file/')) return text;
      return text.replace(FILE_LINK, (link, path: string, query?: string) => {
        const url = entries.get(path)?.url;
        if (!url) return link;
        return query?.includes('download=1') ? `${url}&download=1` : url;
      });
    },
  };
}

/** Put pictures inside the text itself, so an exported copy keeps them. */
export async function embedPictures(
  text: string,
  fetchPicture: (url: string) => Promise<string | null>
): Promise<string> {
  const pictures = new Map<string, string>();
  await Promise.all(
    [...new Set([...text.matchAll(FILE_LINK)].map((m) => m[0]))].map(async (link) => {
      const data = await fetchPicture(link).catch(() => null);
      if (data) pictures.set(link, data);
    })
  );
  return text.replace(FILE_LINK, (link) => pictures.get(link) ?? link);
}
