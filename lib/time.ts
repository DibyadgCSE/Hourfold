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
