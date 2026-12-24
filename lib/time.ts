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
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

/**
 * The same for a field that says when something ends. Both 24:00 and 00:00 mean
 * the midnight at the end of the day there.
 */
export function fromEndClock(value: string) {
  if (value === "24:00") return MINUTES_IN_DAY;
  const minutes = fromClock(value);
  return minutes === 0 ? MINUTES_IN_DAY : minutes;
}

/** What to put in a time field. */
export const toField = (minutes: number) => toClock(minutes % MINUTES_IN_DAY);

/** The same when something ends: midnight goes in as 24:00. */
export const toEndField = (minutes: number) =>
  toClock(minutes % MINUTES_IN_DAY || MINUTES_IN_DAY);

/** Reads "9", "930", "9:30" and "0930" as a time such as "09:30", or null. */
export function readTyped(text: string, isEnd = false) {
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const clock = `${match[1]!.padStart(2, "0")}:${match[2] ?? "00"}`;
  const minutes = isEnd ? fromEndClock(clock) : fromClock(clock);
  if (minutes === null) return null;
  return isEnd ? toEndField(minutes) : toField(minutes);
}

/** "1h 45m", "2h" or "35m". */
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}
