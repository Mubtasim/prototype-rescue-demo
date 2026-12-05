/**
 * Studio time.
 *
 * A class happens at one moment, in one place: "Morning Flow, 7:00 at the studio".
 * The database stores that moment as an instant (timestamptz). Everything a person
 * reads or types (times, days, week boundaries) must use the studio's clock, not the
 * clock of whatever phone or laptop happens to open the app. Otherwise a member in
 * another time zone sees 7:00 as 13:00, and a Saturday-evening class lands on Sunday.
 *
 * Only built-in Intl APIs are used, so there is no extra dependency.
 */

const DEFAULT_TIME_ZONE = "Europe/Zurich";

export function assertTimeZone(tz: string): string {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
  } catch {
    throw new Error(`Unknown studio time zone "${tz}". Use an IANA name such as Europe/Zurich.`);
  }
  return tz;
}

/** The studio's IANA time zone. Set VITE_STUDIO_TIME_ZONE to change it. */
export const STUDIO_TIME_ZONE = assertTimeZone(
  (import.meta.env["VITE_STUDIO_TIME_ZONE"] as string | undefined) || DEFAULT_TIME_ZONE,
);

/** "Europe/Zurich" → "Zurich", for short labels. */
export function zoneCity(tz: string = STUDIO_TIME_ZONE): string {
  return (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}

type Parts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
};

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string) {
  let f = partsFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      weekday: "short",
    });
    partsFormatters.set(tz, f);
  }
  return f;
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Wall-clock fields of an instant on the studio's clock. weekday: 1 = Monday … 7 = Sunday. */
export function studioParts(date: Date, tz: string = STUDIO_TIME_ZONE): Parts {
  const p: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const { type, value } of partsFormatter(tz).formatToParts(date)) p[type] = value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    weekday: WEEKDAYS[p.weekday ?? ""] ?? 0,
  };
}

/** How far the zone is ahead of UTC at this instant, in ms. */
function offsetMs(instant: number, tz: string): number {
  const p = studioParts(new Date(instant), tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(instant / 60000) * 60000;
}

/**
 * The instant at which the studio's clock shows this wall time.
 * month is 1–12; day may overflow (e.g. day 32 = next month), like Date.UTC.
 * A time skipped by a daylight-saving jump (e.g. 02:30 in spring) moves forward by the jump.
 */
export function studioWallTimeToDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  tz: string = STUDIO_TIME_ZONE,
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const first = wall - offsetMs(wall, tz);
  const second = wall - offsetMs(first, tz);
  return new Date(second);
}

/** Calendar key of the studio day this instant falls on, e.g. "2026-12-07". */
export function studioDayKey(date: Date, tz: string = STUDIO_TIME_ZONE): string {
  const p = studioParts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** This week (Monday 00:00 studio time) through the end of next week. */
export function studioTwoWeekRange(now: Date = new Date(), tz: string = STUDIO_TIME_ZONE) {
  const p = studioParts(now, tz);
  const mondayDay = p.day - (p.weekday - 1);
  return {
    from: studioWallTimeToDate(p.year, p.month, mondayDay, 0, 0, tz),
    nextWeek: studioWallTimeToDate(p.year, p.month, mondayDay + 7, 0, 0, tz),
    to: studioWallTimeToDate(p.year, p.month, mondayDay + 14, 0, 0, tz),
  };
}

const textFormatters = new Map<string, Intl.DateTimeFormat>();
function text(date: Date, tz: string, options: Intl.DateTimeFormatOptions): string {
  const key = tz + JSON.stringify(options);
  let f = textFormatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...options });
    textFormatters.set(key, f);
  }
  return f.format(date);
}

/** Formats used by the app, all on the studio's clock. */
export const studioFormat = {
  /** "07:00" */
  time: (d: Date, tz: string = STUDIO_TIME_ZONE) => {
    const p = studioParts(d, tz);
    return `${pad(p.hour)}:${pad(p.minute)}`;
  },
  /** "Mon" */
  weekdayShort: (d: Date, tz: string = STUDIO_TIME_ZONE) => text(d, tz, { weekday: "short" }),
  /** "7 Dec" */
  dayMonth: (d: Date, tz: string = STUDIO_TIME_ZONE) =>
    text(d, tz, { day: "numeric", month: "short" }),
  /** "Monday, 7 December" */
  dayHeading: (d: Date, tz: string = STUDIO_TIME_ZONE) =>
    `${text(d, tz, { weekday: "long" })}, ${text(d, tz, { day: "numeric", month: "long" })}`,
  /** "Mon 7 Dec, 07:00" */
  full: (d: Date, tz: string = STUDIO_TIME_ZONE) =>
    `${studioFormat.weekdayShort(d, tz)} ${studioFormat.dayMonth(d, tz)}, ${studioFormat.time(d, tz)}`,
  /** "7 Dec 2026" */
  date: (d: Date, tz: string = STUDIO_TIME_ZONE) =>
    text(d, tz, { day: "numeric", month: "short", year: "numeric" }),
};

/** Value for an <input type="datetime-local"> showing this instant on the studio's clock. */
export function toStudioInputValue(iso: string, tz: string = STUDIO_TIME_ZONE): string {
  const p = studioParts(new Date(iso), tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Reads an <input type="datetime-local"> value as studio time and returns the instant (ISO). */
export function fromStudioInputValue(value: string, tz: string = STUDIO_TIME_ZONE): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) throw new Error("Pick a date and time for the class.");
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number) as [number, number, number, number, number];
  return studioWallTimeToDate(y, mo, d, h, mi, tz).toISOString();
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}
