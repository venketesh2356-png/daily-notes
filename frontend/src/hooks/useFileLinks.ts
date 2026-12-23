import { useEffect, useSyncExternalStore } from 'react';
import client from '../api/client';
import { createFileLinks, embedPictures, pathsIn } from '../utils/fileLinks';

const fileLinks = createFileLinks(async (paths) => {
  // On a shared note nobody may be signed in, and its links already work.
  if (!localStorage.getItem('authToken')) return { links: {}, expiresAt: Date.now() + 7200_000 };
  const res = await client.post<{ links: Record<string, string>; expiresAt: number }>(
    '/files/links',
    { paths }
  );
  return res.data;
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void fileLinks.refresh();
});

/** `text` (an address, or a whole page) with links that open its uploaded files. */
export function useFileLinks(text: string): { text: string; ready: boolean } {
  const linked = useSyncExternalStore(fileLinks.subscribe, () => fileLinks.apply(text));
  const ready = useSyncExternalStore(fileLinks.subscribe, () => fileLinks.isKnown(text));
  useEffect(() => {
    void fileLinks.load(pathsIn(text));
  }, [text]);
  return { text: linked, ready };
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the picture'));
    reader.readAsDataURL(blob);
  });
}

/** For exports and printing: uploaded pictures are saved inside the copy. */
export async function withPicturesInside(text: string): Promise<string> {
  await fileLinks.load(pathsIn(text));
  return embedPictures(text, async (link) => {
    const res = await fetch(fileLinks.apply(link));
    const blob = await res.blob();
    return res.ok && blob.type.startsWith('image/') ? toDataUrl(blob) : null;
  });
}
