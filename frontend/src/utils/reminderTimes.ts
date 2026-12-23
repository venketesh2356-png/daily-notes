import type { ReminderRepeat } from '../types';

const MINUTE = 60_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** A moment as the values that date and time boxes use, on this device's clock. */
export function toDateAndTime(at: Date): { date: string; time: string } {
  return {
    date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
    time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  };
}

/** One hour from now, on the next 5 minutes. */
export function defaultReminderTime(now: Date): Date {
  return new Date(Math.ceil((now.getTime() + 60 * MINUTE) / (5 * MINUTE)) * 5 * MINUTE);
}

export function quickReminderTimes(now: Date): { label: string; at: Date }[] {
  const on = (days: number, hour: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);
  const times = [
    // A minute box drops the seconds, so round up to be at least 10 minutes away.
    { label: 'In 10 min', at: new Date(Math.ceil((now.getTime() + 10 * MINUTE) / MINUTE) * MINUTE) },
    { label: 'Today 8 PM', at: on(0, 20) },
    { label: 'Tomorrow 9 AM', at: on(1, 9) },
  ];
  return times.filter(({ at }) => at.getTime() - now.getTime() >= 10 * MINUTE);
}

export const REPEAT_LABELS: Record<ReminderRepeat, string> = {
  daily: 'Every day',
  weekly: 'Every week',
  monthly: 'Every month',
};
