export const MINUTES_IN_DAY = 24 * 60;

/** Minutes after midnight as the clock shows them: 540 is "09:00". */
export function toClock(minutes: number) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  return `${hours}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The value of a time field as minutes after midnight, or null if it is empty. */
export function fromClock(value: string) {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes < MINUTES_IN_DAY ? minutes : null;
}

/**
 * The same for a field that says when something ends. Browsers have no 24:00 to
 * choose, so 00:00 there means the midnight at the end of the day.
 */
export function fromEndClock(value: string) {
  const minutes = fromClock(value);
  return minutes === 0 ? MINUTES_IN_DAY : minutes;
}

/** What to put in a time field: the end of the day goes in as 00:00. */
export const toField = (minutes: number) => toClock(minutes % MINUTES_IN_DAY);

/** "1h 45m", "2h" or "35m". */
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}
