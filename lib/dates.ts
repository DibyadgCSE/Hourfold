/**
 * Days are strings such as "2026-12-22", the way the database keeps them. They
 * mean a date on the calendar, not a moment, so no time zone can shift them.
 */
export type Day = string;

const asUtc = (day: Day) => new Date(`${day}T00:00:00Z`);

export function isDay(value: string | null | undefined): value is Day {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = asUtc(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The date on this device's calendar at this moment. */
export function dayOf(moment: Date): Day {
  const month = String(moment.getMonth() + 1).padStart(2, "0");
  const date = String(moment.getDate()).padStart(2, "0");
  return `${String(moment.getFullYear()).padStart(4, "0")}-${month}-${date}`;
}

/** Minutes since midnight on this device's clock. */
export const minuteOf = (moment: Date) =>
  moment.getHours() * 60 + moment.getMinutes();

export function addDays(day: Day, count: number): Day {
  const date = asUtc(day);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** How many days `to` comes after `from`. */
export const daysBetween = (from: Day, to: Day) =>
  Math.round((asUtc(to).getTime() - asUtc(from).getTime()) / 86_400_000);

/** "Mon" */
export const weekday = (day: Day) => format(day, { weekday: "short" });

/** The first day of the week that holds `day`. 0 is Sunday, 1 is Monday. */
export function startOfWeek(day: Day, weekStartsOn: number): Day {
  return addDays(day, -((asUtc(day).getUTCDay() - weekStartsOn + 7) % 7));
}

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
  asUtc(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

/** "Tuesday, 22 December" */
export const longDay = (day: Day) =>
  `${format(day, { weekday: "long" })}, ${format(day, { day: "numeric", month: "long" })}`;

/** "Tue 22 Dec" */
export const shortDay = (day: Day) =>
  `${format(day, { weekday: "short" })} ${format(day, { day: "numeric" })} ${format(day, { month: "short" }).slice(0, 3)}`;

/** "22 Dec" */
export const dayAndMonth = (day: Day) => shortDay(day).slice(4);

/** "today", "tomorrow", or the short date. */
export function dayWord(day: Day, today: Day) {
  if (day === today) return "today";
  if (day === addDays(today, 1)) return "tomorrow";
  return shortDay(day);
}
