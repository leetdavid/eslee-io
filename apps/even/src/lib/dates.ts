// An expense's date is a calendar day, "2026-12-14", with no time zone.

const utc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

const shortDay = utc({ day: "numeric", month: "short" });
const fullDay = utc({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const month = utc({ month: "long", year: "numeric" });

/** "14 Dec" */
export const formatDay = (day: string) => shortDay.format(asDate(day));
/** "Monday 14 December 2026" */
export const formatFullDay = (day: string) => fullDay.format(asDate(day)).replace(",", "");
/** "December 2026" */
export const formatMonth = (day: string) => month.format(asDate(day));

/** Today where the person is, not in UTC. */
export function today(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = asDate(text);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}
