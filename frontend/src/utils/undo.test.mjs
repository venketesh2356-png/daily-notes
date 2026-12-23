import assert from 'node:assert/strict';
import { test } from 'node:test';
import { putBack, putBackUnder } from './undo.ts';

const items = (...ids) => ids.map((id) => ({ id }));
const ids = (list) => list.map((x) => x.id).join('');

test('undo puts a deleted item back in its place, once', () => {
  assert.equal(ids(putBack(items('a', 'c'), { id: 'b' }, 1)), 'abc');
  assert.equal(ids(putBack(items('a', 'b'), { id: 'b' }, 0)), 'ab');
  // The list got shorter in the meantime.
  assert.equal(ids(putBack(items('a'), { id: 'b' }, 5)), 'ab');
});

test('undoing a clear keeps what was drawn since on top', () => {
  assert.equal(ids(putBackUnder(items('c'), items('a', 'b'))), 'abc');
  assert.equal(ids(putBackUnder(items('a', 'b', 'c'), items('a', 'b'))), 'abc');
});
