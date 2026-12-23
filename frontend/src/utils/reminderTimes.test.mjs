import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultReminderTime, quickReminderTimes, toDateAndTime } from './reminderTimes.ts';

test('a new reminder starts about an hour ahead, on this device\'s clock', () => {
  const at = toDateAndTime(defaultReminderTime(new Date(2026, 11, 31, 23, 32, 10)));
  assert.deepEqual(at, { date: '2027-01-01', time: '00:35' });
});

test('quick times are always in the future', () => {
  const names = (now) => quickReminderTimes(now).map((q) => q.label);
  assert.deepEqual(names(new Date(2026, 11, 31, 15, 0)), ['In 10 min', 'Today 8 PM', 'Tomorrow 9 AM']);
  assert.deepEqual(names(new Date(2026, 11, 31, 20, 0)), ['In 10 min', 'Tomorrow 9 AM']);
  const late = quickReminderTimes(new Date(2026, 11, 31, 22, 0, 30));
  assert.deepEqual(late.map((q) => toDateAndTime(q.at)), [
    { date: '2026-12-31', time: '22:11' },
    { date: '2027-01-01', time: '09:00' },
  ]);
});
