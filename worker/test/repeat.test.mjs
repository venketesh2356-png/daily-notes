import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isTimeZone, timesAround, upcoming } from '../src/repeat.ts';

const series = (repeat, timeZone, repeatFrom) => ({ repeat, timeZone, repeatFrom });
/** The next `count` times after the first one. */
function run(s, count) {
  const out = [];
  let now = Date.parse(s.repeatFrom);
  for (let i = 0; i < count; i++) {
    const { next } = timesAround(s, now);
    out.push(next);
    now = Date.parse(next);
  }
  return out;
}

test('daily and weekly times keep the same hour when the clocks change', () => {
  // New York: clocks go forward on 14 March 2027, and back on 7 November 2027.
  assert.deepEqual(run(series('daily', 'America/New_York', '2027-03-13T01:00:00.000Z'), 3), [
    '2027-03-14T01:00:00.000Z', '2027-03-15T00:00:00.000Z', '2027-03-16T00:00:00.000Z',
  ]);
  assert.deepEqual(run(series('weekly', 'America/New_York', '2027-11-02T13:00:00.000Z'), 2), [
    '2027-11-09T14:00:00.000Z', '2027-11-16T14:00:00.000Z',
  ]);
});

test('a time the clocks skip moves later that day, then goes back to normal', () => {
  // 2:30 AM does not exist on 14 March 2027.
  assert.deepEqual(run(series('daily', 'America/New_York', '2027-03-13T07:30:00.000Z'), 2), [
    '2027-03-14T07:30:00.000Z', '2027-03-15T06:30:00.000Z',
  ]);
});

test('a time the clocks repeat arrives once', () => {
  const times = run(series('daily', 'America/New_York', '2027-11-06T05:30:00.000Z'), 2);
  assert.equal(times.length, new Set(times.map((t) => t.slice(0, 10))).size);
  assert.equal(times[1], '2027-11-08T06:30:00.000Z');
});

test('monthly on the 31st uses the last day of shorter months, on the local calendar', () => {
  // 31 January 2028, 00:30 in India, is still 30 January in UTC.
  assert.deepEqual(run(series('monthly', 'Asia/Kolkata', '2028-01-30T19:00:00.000Z'), 3), [
    '2028-02-28T19:00:00.000Z', '2028-03-30T19:00:00.000Z', '2028-04-29T19:00:00.000Z',
  ]);
});

test('long gaps are skipped, and a first time still to come is kept', () => {
  const daily = series('daily', 'Asia/Kolkata', '2027-01-01T03:30:00.000Z');
  const now = Date.parse('2029-06-15T12:00:00.000Z');
  assert.deepEqual(timesAround(daily, now), {
    latest: '2029-06-15T03:30:00.000Z', next: '2029-06-16T03:30:00.000Z',
  });
  assert.deepEqual(upcoming(daily, now), {
    remindAt: '2029-06-16T03:30:00.000Z', nextAt: '2029-06-17T03:30:00.000Z',
  });
  assert.equal(upcoming(daily, Date.parse('2026-12-25T00:00:00.000Z')).remindAt, daily.repeatFrom);
});

test('only real time zones are accepted', () => {
  assert.ok(isTimeZone('Asia/Kolkata'));
  for (const bad of ['Mars/Base', '', undefined, 5, 'x'.repeat(100)]) assert.ok(!isTimeZone(bad));
});
