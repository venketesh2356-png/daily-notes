// The server does not know where you are, so the app sends the exact start and
// end of a day or month on this device's clock.

export interface TimeRange {
  from: string;
  to: string;
}

const range = (start: Date, end: Date): TimeRange => ({
  from: start.toISOString(),
  to: end.toISOString(),
});

export function localDayRange(day: Date | string = new Date()): TimeRange | undefined {
  let d = day;
  if (typeof d === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    if (!m) return undefined;
    d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return range(
    new Date(d.getFullYear(), d.getMonth(), d.getDate()),
    new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  );
}

export function localMonthRange(month: string): TimeRange | undefined {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return undefined;
  const [year, index] = [Number(m[1]), Number(m[2]) - 1];
  return range(new Date(year, index, 1), new Date(year, index + 1, 1));
}
