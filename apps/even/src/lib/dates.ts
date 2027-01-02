// An expense's date is a calendar day, "2026-12-14", with no time zone.

const utc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

const shortDay = utc({ day: "numeric", month: "short" });
const dayWithYear = utc({ day: "numeric", month: "short", year: "numeric" });
const fullDay = utc({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const month = utc({ month: "long", year: "numeric" });

/** "14 Dec" */
export const formatDay = (day: string) => shortDay.format(asDate(day));
/** "14 Dec 2026" */
export const formatDayWithYear = (day: string) => dayWithYear.format(asDate(day));
/** "Monday 14 December 2026" */
export const formatFullDay = (day: string) => fullDay.format(asDate(day)).replace(",", "");
/** "December 2026" */
export const formatMonth = (day: string) => month.format(asDate(day));

/** Today where the person is, not in UTC. */
export function today(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The same day on the person's own calendar, which is what a date picker works in. */
export function localDate(day: string): Date {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

type WeekInfo = { firstDay: number };

/** The day a week starts on for a language: 0 is Sunday. Sunday when the browser cannot say. */
export function weekStartsOn(language: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  try {
    const locale = new Intl.Locale(language) as Intl.Locale & {
      getWeekInfo?: () => WeekInfo;
      weekInfo?: WeekInfo;
    };
    // Intl counts Monday as 1 and Sunday as 7.
    const firstDay = locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay ?? 7;
    return (firstDay % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  } catch {
    // Intl refuses some tags a browser can report, such as "en-US@posix" or an empty one.
    return 0;
  }
}

export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = asDate(text);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}
