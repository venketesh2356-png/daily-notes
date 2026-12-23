import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_NOTES, fetchPages, joinOlder } from './paging.ts';

const server = (total) => {
  const all = Array.from({ length: total }, (_, i) => ({ id: i + 1 }));
  const calls = [];
  const get = async (page, size) => {
    calls.push([page, size]);
    return all.slice((page - 1) * size, page * size);
  };
  return { get, calls };
};

test('long lists are read page by page until the end', async () => {
  const s = server(450);
  assert.equal((await fetchPages(ALL_NOTES, s.get)).length, 450);
  assert.deepEqual(s.calls, [[1, 200], [2, 200], [3, 200]]);
  assert.equal((await fetchPages(300, server(450).get)).length, 300);
  const small = server(450);
  assert.equal((await fetchPages(150, small.get)).length, 150);
  assert.deepEqual(small.calls, [[1, 150]]);
});

test('a note that moves between pages is listed once', async () => {
  const pages = [Array.from({ length: 200 }, (_, i) => ({ id: i })), [{ id: 199 }, { id: 200 }]];
  const got = await fetchPages(ALL_NOTES, async (page) => pages[page - 1] ?? []);
  assert.equal(got.length, 201);
});

test('the newest copy of a note wins over an older one', () => {
  const joined = joinOlder([{ id: 2, v: 'new' }], [{ id: 1, v: 'old' }, { id: 2, v: 'old' }]);
  assert.deepEqual(joined, [{ id: 2, v: 'new' }, { id: 1, v: 'old' }]);
});
