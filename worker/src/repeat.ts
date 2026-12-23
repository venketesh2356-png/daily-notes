// When a repeating reminder is due. Times follow the clock on the wall where it was
// set, so "8 PM every day" stays 8 PM when the clocks change.

export const REPEATS = ["daily", "weekly", "monthly"] as const;
export type Repeat = (typeof REPEATS)[number];

export interface Series {
  repeat: Repeat;
  timeZone: string;
  /** The first time, which all the others are counted from. */
  repeatFrom: string;
}

const DAY_MS = 86_400_000;
const clocks = new Map<string, Intl.DateTimeFormat>();

function clock(timeZone: string): Intl.DateTimeFormat {
  let format = clocks.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    clocks.set(timeZone, format);
  }
  return format;
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value || value.length > 64) return false;
  try {
    clock(value);
    return true;
  } catch {
    return false;
  }
}

/** What the wall clock shows at a moment, written as if it were UTC. */
function wallTime(at: number, timeZone: string): Date {
  const part: Record<string, number> = {};
  for (const { type, value } of clock(timeZone).formatToParts(at)) part[type] = Number(value);
  return new Date(
    Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second)
  );
}

function fromWallTime(wall: number, timeZone: string): number {
  const offset = (at: number) => wallTime(at, timeZone).getTime() - at;
  const first = wall - offset(wall);
  const second = wall - offset(first);
  // They differ next to a clock change. A time the clocks skip moves later.
  return second === first || offset(second) === offset(first) ? second : Math.max(first, second);
}

function occurrence(start: Date, series: Series, n: number): number {
  const [y, m, d] = [start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()];
  const time = start.getTime() - Date.UTC(y, m, d);
  let day: number;
  if (series.repeat === "monthly") {
    const lastDay = new Date(Date.UTC(y, m + n + 1, 0)).getUTCDate();
    day = Date.UTC(y, m + n, Math.min(d, lastDay));
  } else {
    day = Date.UTC(y, m, d + n * (series.repeat === "weekly" ? 7 : 1));
  }
  return fromWallTime(day + time, series.timeZone);
}

/** The latest time that is not after `now` (or the first one), and the one after it. */
export function timesAround(series: Series, now: number): { latest: string; next: string } {
  const start = wallTime(Date.parse(series.repeatFrom), series.timeZone);
  const today = wallTime(now, series.timeZone);
  const passed =
    series.repeat === "monthly"
      ? (today.getUTCFullYear() - start.getUTCFullYear()) * 12 +
        today.getUTCMonth() -
        start.getUTCMonth()
      : Math.floor(
          (today.getTime() - start.getTime()) / (series.repeat === "weekly" ? 7 * DAY_MS : DAY_MS)
        );
  let n = Math.max(0, passed - 1);
  while (occurrence(start, series, n + 1) <= now) n++;
  return {
    latest: new Date(occurrence(start, series, n)).toISOString(),
    next: new Date(occurrence(start, series, n + 1)).toISOString(),
  };
}

/** The first time still to come, and the one after it. */
export function upcoming(series: Series, now: number): { remindAt: string; nextAt: string } {
  let { latest, next } = timesAround(series, now);
  if (Date.parse(latest) <= now) ({ latest, next } = timesAround(series, Date.parse(next)));
  return { remindAt: latest, nextAt: next };
}

/** Runs every minute: a repeating reminder not dismissed by its next time moves on to it. */
export async function moveRepeatingReminders(db: D1Database): Promise<void> {
  const now = Date.now();
  const { results } = await db
    .prepare(
      `SELECT "id", "repeat", "timeZone", "repeatFrom", "nextAt" FROM "Reminder"
       WHERE "nextAt" <= ? AND "fired" = 0 ORDER BY "nextAt" LIMIT 50`
    )
    .bind(new Date(now).toISOString())
    .all<Series & { id: number; nextAt: string }>();
  if (results.length === 0) return;
  await db.batch(
    results.map((r) => {
      const { latest, next } = timesAround(r, now);
      return db
        .prepare(
          `UPDATE "Reminder" SET "remindAt" = ?, "nextAt" = ?, "notifiedAt" = NULL
           WHERE "id" = ? AND "nextAt" = ?`
        )
        .bind(latest, next, r.id, r.nextAt);
    })
  );
}
