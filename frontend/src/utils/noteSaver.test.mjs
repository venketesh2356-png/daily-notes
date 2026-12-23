import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { mergeChecklist, mergeModule, mergeText } from './merge.ts';
import { decryptLockedNote, encryptLockedNote, encryptNoteContent } from './noteCrypto.ts';
import { noteSaver, rawBase, readNote } from './noteSaver.ts';

const LOCK = { passphrase: 'secret-1', hint: '' };

test('tool lists edited on two devices keep both changes', () => {
  const base = [{ id: 'a', t: 1 }, { id: 'b', t: 1 }, { id: 'c', t: 1 }];
  const mine = [{ id: 'new1', t: 1 }, { id: 'a', t: 2 }, { id: 'b', t: 1 }, { id: 'c', t: 1 }];
  const theirs = [{ id: 'a', t: 1, x: 1 }, { id: 'c', t: 1 }, { id: 'new2', t: 1 }];
  assert.deepEqual(mergeModule(base, mine, theirs), [
    { id: 'new1', t: 1 },
    { id: 'a', t: 2, x: 1 },
    { id: 'c', t: 1 },
    { id: 'new2', t: 1 },
  ]);
  // Deleted on one device but changed on the other: the change is kept.
  assert.deepEqual(mergeModule([{ id: 'a', t: 1 }], [], [{ id: 'a', t: 2 }]), [{ id: 'a', t: 2 }]);
  // Nested lists, such as expenses inside one object.
  assert.deepEqual(
    mergeModule({ e: [], n: 1 }, { e: [{ id: '1' }], n: 1 }, { e: [{ id: '2' }], n: 5 }),
    { e: [{ id: '2' }, { id: '1' }], n: 5 }
  );
});

test('text edited on two devices is combined, or reported when it cannot be', () => {
  assert.deepEqual(mergeText('a\nb\nc', 'A\nb\nc', 'a\nb\nC'), { text: 'A\nb\nC', overlap: false });
  assert.deepEqual(mergeText('a', 'a\nmine', 'a\ntheirs'), { text: 'a\ntheirs\nmine', overlap: false });
  assert.deepEqual(mergeText('', 'mine', 'theirs'), { text: 'theirs\nmine', overlap: false });
  assert.equal(mergeText('a\nb', 'a\nmine', 'a\ntheirs').overlap, true);
  assert.match(mergeModule('x', 'mine', 'theirs'), /mine[^]*theirs/);
});

test('checklists are combined by text', () => {
  const item = (text, completed = false) => ({ text, completed });
  const merged = mergeChecklist([item('milk')], [item('milk', true)], [item('milk'), item('eggs')]);
  assert.deepEqual(merged.map((i) => [i.text, i.completed]), [['milk', true], ['eggs', false]]);
});

test('a locked note keeps its checklist inside the lock', async () => {
  const items = [{ text: 'PIN --> 1234', completed: true }];
  const locked = await encryptLockedNote({ content: 'body', checklistItems: items }, LOCK.passphrase);
  assert.ok(!locked.includes('PIN') && !locked.includes('CHECKLIST'));
  const opened = await decryptLockedNote(locked, LOCK.passphrase);
  assert.equal(opened.content, 'body');
  assert.deepEqual(opened.checklistItems, [{ ...items[0], position: 0 }]);

  // Locked by an older version: the checklist was left outside.
  const old = await encryptNoteContent('old body', LOCK.passphrase);
  const note = await readNote({ updatedAt: '1', title: 't', content: old, checklistItems: items }, [LOCK]);
  assert.equal(note.content, 'old body');
  assert.equal(note.checklistItems[0].text, 'PIN --> 1234');
});

// A small stand-in for the API that refuses outdated saves, like the real one.
function fakeServer(note) {
  const state = { id: 1, title: 'T', content: '', checklistItems: [], updatedAt: 'v1', ...note };
  const sent = [];
  let version = 1;
  const send = async (_id, payload) => {
    sent.push(payload);
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (payload.baseUpdatedAt !== state.updatedAt) {
      throw Object.assign(new Error('409'), { response: { status: 409, data: { current: { ...state } } } });
    }
    const { title, content, checklistItems } = payload;
    Object.assign(state, JSON.parse(JSON.stringify({ title, content, checklistItems })));
    state.updatedAt = `v${++version}`;
    return { ...state };
  };
  const elsewhere = (change) => Object.assign(state, change, { updatedAt: `v${++version}` });
  return { state, sent, send, elsewhere };
}

beforeEach(() => noteSaver.clear());

test('a failed save keeps the text and sends it with the next one', async () => {
  const server = fakeServer({ content: 'a' });
  noteSaver.setBase(1, rawBase(server.state));
  noteSaver.edit(1, { title: 'New title', content: 'a typed' }, null);
  await assert.rejects(noteSaver.save(1, () => Promise.reject(new Error('500'))));
  assert.equal(noteSaver.getUnsaved(1).edit.content, 'a typed');
  assert.ok(noteSaver.hasUnsaved());
  noteSaver.edit(1, { content: 'a typed more' }, null);
  await noteSaver.save(1, server.send);
  assert.equal(server.state.title, 'New title');
  assert.equal(server.state.content, 'a typed more');
  assert.ok(!noteSaver.hasUnsaved());
});

test('fast typing never conflicts with its own saves', async () => {
  const server = fakeServer({ content: 'a' });
  noteSaver.setBase(1, rawBase(server.state));
  noteSaver.edit(1, { content: 'ab' }, null);
  const first = noteSaver.save(1, server.send);
  while (server.sent.length === 0) await new Promise((resolve) => setTimeout(resolve, 1));
  noteSaver.edit(1, { content: 'abc' }, null);
  const second = noteSaver.save(1, server.send);
  assert.equal((await first).merged, false);
  await second;
  assert.equal(server.state.content, 'abc');
  assert.equal(server.sent.length, 2);
});

test('an edit from another device is combined, or kept when lines clash', async () => {
  const server = fakeServer({ content: 'one\ntwo\nthree' });
  noteSaver.setBase(1, rawBase(server.state));
  server.elsewhere({ content: 'ONE\ntwo\nthree' });
  noteSaver.edit(1, { content: 'one\ntwo\nTHREE' }, null);
  const outcome = await noteSaver.save(1, server.send);
  assert.equal(server.state.content, 'ONE\ntwo\nTHREE');
  assert.deepEqual([outcome.merged, outcome.overlap], [true, false]);

  server.elsewhere({ content: 'theirs' });
  noteSaver.edit(1, { content: 'mine' }, null);
  const clash = await noteSaver.save(1, server.send);
  assert.equal(server.state.content, 'mine');
  assert.equal(clash.overlap, true);
  assert.equal(server.sent.at(-1).keepOverwritten, true);
});

test('locked notes merge by their text and never send it readable', async () => {
  const server = fakeServer({
    content: await encryptLockedNote({ content: 'one\ntwo', checklistItems: [] }, LOCK.passphrase),
  });
  noteSaver.setBase(1, await readNote(server.state, [LOCK]));
  server.elsewhere({
    content: await encryptLockedNote({ content: 'ONE\ntwo', checklistItems: [] }, LOCK.passphrase),
  });
  noteSaver.edit(1, { checklistItems: [{ text: 'hidden item', completed: false }] }, LOCK);
  await noteSaver.save(1, server.send);
  noteSaver.edit(1, { content: 'ONE\nTWO' }, LOCK);
  await noteSaver.save(1, server.send);
  assert.ok(!JSON.stringify(server.sent).includes('hidden item'));
  const opened = await decryptLockedNote(server.state.content, LOCK.passphrase);
  assert.equal(opened.content, 'ONE\nTWO');
  assert.equal(opened.checklistItems[0].text, 'hidden item');
});

test('typing in a note locked elsewhere does not unlock it', async () => {
  const server = fakeServer({ content: 'plain' });
  noteSaver.setBase(1, rawBase(server.state));
  const locked = await encryptLockedNote({ content: 'plain', checklistItems: [] }, 'other');
  server.elsewhere({ content: locked });
  noteSaver.edit(1, { content: 'plain more' }, null);
  await assert.rejects(noteSaver.save(1, server.send), /locked on another device/);
  assert.equal(server.state.content, locked);
  assert.equal(noteSaver.getUnsaved(1).edit.content, 'plain more');
});
