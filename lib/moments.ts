import { addDays, type Day } from "./dates";
import { MINUTES_IN_DAY } from "./time";

/**
 * A moment is in milliseconds, the same everywhere. What the clock on the wall
 * said then depends on the time zone, which every recording keeps.
 */
export type Moment = number;

const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(timeZone: string) {
  let format = formats.get(timeZone);
  if (!format) {
    const options: Intl.DateTimeFormatOptions = {
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    };
    try {
      format = new Intl.DateTimeFormat("en-US", { ...options, timeZone });
    } catch {
      // An older browser may not know a zone that another device used.
      format = new Intl.DateTimeFormat("en-US", options);
    }
    formats.set(timeZone, format);
  }
  return format;
}

/** The date and the minute of the day that the clock showed at this moment. */
export function wallClock(moment: Moment, timeZone: string) {
  const parts = Object.fromEntries(
    formatFor(timeZone)
      .formatToParts(moment)
      .map(({ type, value }) => [type, value]),
  );
  return {
    day: `${parts.year!.padStart(4, "0")}-${parts.month}-${parts.day}` as Day,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** The moment when the clock showed this time. 1440 is the end of the day. */
export function momentAt(day: Day, minute: number, timeZone: string): Moment {
  const wanted = Date.parse(`${day}T00:00:00Z`) + minute * 60_000;
  const shownAt = (moment: Moment) => {
    const shown = wallClock(moment, timeZone);
    return Date.parse(`${shown.day}T00:00:00Z`) + shown.minute * 60_000;
  };
  let moment = wanted;
  // The second round corrects a guess on the other side of a clock change.
  for (let round = 0; round < 2; round += 1) moment += wanted - shownAt(moment);
  return moment;
}

export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

type Timed = { started_at: string; ended_at: string | null; time_zone: string };

export const startOf = (recording: Timed): Moment => Date.parse(recording.started_at);

/** A recording that is still running ends now, as far as anyone can tell. */
export const endOf = (recording: Timed, now: Moment): Moment =>
  recording.ended_at
    ? Date.parse(recording.ended_at)
    : Math.max(now, startOf(recording));

/** The part of a recording that falls on this day, or null. */
export function partOn(day: Day, recording: Timed, now: Moment) {
  const zone = recording.time_zone;
  const [from, to] = [startOf(recording), endOf(recording, now)];
  const start = wallClock(from, zone);
  const end = wallClock(to, zone);
  if (start.day > day || end.day < day) return null;
  if (end.day === day && end.minute === 0 && start.day < day) return null;
  const startsHere = start.day === day;
  const endsHere = end.day === day;
  const startMinute = startsHere ? start.minute : 0;
  const endMinute = endsHere ? end.minute : MINUTES_IN_DAY;
  return {
    start: startMinute,
    // Even a moment is drawn as a minute. When clocks go back, a recording can
    // seem to end before it started.
    end: Math.min(MINUTES_IN_DAY, Math.max(endMinute, startMinute + 1)),
    /** Real time that passed, whatever the clocks did. */
    minutes:
      ((endsHere ? to : momentAt(day, MINUTES_IN_DAY, zone)) -
        (startsHere ? from : momentAt(day, 0, zone))) /
      60_000,
    isLive: recording.ended_at === null && endsHere,
  };
}

/** Longer than this, an end before the start is a slip, not a late night. */
const LONGEST_NIGHT = 12 * 60;

/**
 * Turns the two times of a form into moments. An end that is earlier on the
 * clock is after midnight, unless that would make it unlikely long.
 */
export function momentsBetween(day: Day, start: number, end: number, timeZone: string) {
  const isNextDay = end <= start;
  if (isNextDay && end + MINUTES_IN_DAY - start > LONGEST_NIGHT) return null;
  return {
    start: momentAt(day, start, timeZone),
    end: isNextDay
      ? momentAt(addDays(day, 1), end, timeZone)
      : momentAt(day, end, timeZone),
  };
}

/** The first moment after `start` when the clock showed this time. */
export function nextTime(start: Moment, minute: number, timeZone: string): Moment {
  const { day } = wallClock(start, timeZone);
  const sameDay = momentAt(day, minute, timeZone);
  return sameDay > start ? sameDay : momentAt(addDays(day, 1), minute, timeZone);
}

/** "0:50:01" */
export function stopwatch(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const two = (value: number) => String(value).padStart(2, "0");
  return `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}
