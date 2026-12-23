import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFileLinks, embedPictures, pathsIn } from './fileLinks.ts';

const at = (path) => `https://api.test/api/uploads/file/${path}`;
const later = () => Date.now() + 86_400_000;
const signer = (calls) => async (paths) => {
  calls.push(paths);
  const mine = paths.filter((p) => p.startsWith('1/'));
  return { links: Object.fromEntries(mine.map((p) => [p, `${at(p)}?k=ok`])), expiresAt: later() };
};

test('files in a note get working links, asked for together and only once', async () => {
  const calls = [];
  const links = createFileLinks(signer(calls));
  const note = `![x](${at('1/a.png')}) [y](${at('1/b.pdf')}?download=1) ![z](${at('2/theirs.png')}?k=theirs) https://example.com/a.png`;
  assert.equal(links.apply(note), note);
  assert.equal(links.isKnown(note), false);
  await Promise.all([links.load(pathsIn(note)), links.load(['1/a.png'])]);
  assert.equal(links.isKnown(note), true);
  assert.equal(
    links.apply(note),
    `![x](${at('1/a.png')}?k=ok) [y](${at('1/b.pdf')}?k=ok&download=1) ![z](${at('2/theirs.png')}?k=theirs) https://example.com/a.png`
  );
  await links.load(pathsIn(note));
  assert.deepEqual(calls, [['1/a.png', '1/b.pdf', '2/theirs.png']]);
});

test('an old link pasted into a note is replaced', async () => {
  const links = createFileLinks(signer([]));
  await links.load(['1/a.png']);
  assert.equal(links.apply(`${at('1/a.png')}?k=old`), `${at('1/a.png')}?k=ok`);
});

test('links about to run out are renewed, and kept if that fails', async () => {
  let online = true;
  let n = 0;
  const links = createFileLinks(async (paths) => {
    if (!online) throw new Error('offline');
    n++;
    return { links: { [paths[0]]: `${at(paths[0])}?k=${n}` }, expiresAt: Date.now() + 60_000 };
  });
  await links.load(['1/a.png']);
  await links.refresh();
  assert.equal(links.apply(at('1/a.png')), `${at('1/a.png')}?k=2`);
  online = false;
  await links.refresh();
  assert.equal(links.apply(at('1/a.png')), `${at('1/a.png')}?k=2`);
});

test('an exported copy holds its pictures, and leaves other files as links', async () => {
  const text = `![x](${at('1/a.png')}) [y](${at('1/b.pdf')}) ![gone](${at('1/c.png')})`;
  const out = await embedPictures(text, async (url) => {
    if (url.includes('c.png')) throw new Error('gone');
    return url.endsWith('.png') ? 'data:image/png;base64,AA' : null;
  });
  assert.equal(out, text.replace(at('1/a.png'), 'data:image/png;base64,AA'));
});
