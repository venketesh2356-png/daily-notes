process.env.TZ = 'Asia/Kolkata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeToolBackup, planNoteRestore } from './backupPlan.ts';
import { localDayRange, localMonthRange } from './dayRange.ts';

const note = (id, title, createdAt, content = '') => ({ id, title, createdAt, content });

test('restoring adds only the notes that are missing', () => {
  const backup = [note(1, 'A', 't1'), note(2, 'B', 't2'), note(3, 'Gone', 't3')];
  const account = [note(1, 'A edited since', 't1', 'new text'), note(2, 'B', 't2')];
  const plan = planNoteRestore(backup, account);
  assert.deepEqual(plan.missing.map((n) => n.title), ['Gone']);
  assert.equal(plan.alreadyThere, 2);
  // Restored once already: new id, same creation time, even if renamed.
  assert.equal(planNoteRestore(backup, [...account, note(9, 'Renamed', 't3')]).missing.length, 0);
});

test('restoring recognises copies made by the old restore, and keeps real twins', () => {
  const old = note(50, 'A', 'later', 'text');
  assert.equal(planNoteRestore([note(1, 'A', 't1', 'text')], [old]).missing.length, 0);
  const twins = [note(1, 'Same', 't', 'x'), note(2, 'Same', 't', 'x')];
  assert.equal(planNoteRestore(twins, [note(1, 'Same', 't', 'x')]).missing.length, 1);
  // Another account can use the same id for a different note.
  assert.equal(planNoteRestore([note(1, 'A', 't1')], [note(1, 'Z', 't9')]).missing.length, 1);
});

test('restoring a tool keeps newer changes and can be repeated', () => {
  const current = [{ id: 'a', done: true }, { id: 'new' }];
  const once = mergeToolBackup(current, [{ id: 'a', done: false }, { id: 'lost' }]);
  assert.deepEqual(new Set(once.map((t) => `${t.id}:${t.done}`)), new Set(['a:true', 'new:undefined', 'lost:undefined']));
  const text = mergeToolBackup('now', 'before');
  assert.equal(mergeToolBackup(text, 'before'), text);
  assert.deepEqual(mergeToolBackup(null, [1]), [1]);
});

test('a day starts at midnight on this device', () => {
  const start = '2026-12-22T18:30:00.000Z';
  const day = { from: start, to: '2026-12-23T18:30:00.000Z' };
  assert.deepEqual(localDayRange(new Date('2026-12-22T19:00:00Z')), day); // 00:30 in India
  assert.deepEqual(localDayRange('2026-12-23'), day);
  assert.deepEqual(localMonthRange('2026-12'), {
    from: '2026-11-30T18:30:00.000Z',
    to: '2026-12-31T18:30:00.000Z',
  });
  assert.equal(localDayRange('junk'), undefined);
});
