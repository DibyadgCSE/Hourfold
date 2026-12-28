import type { HeardBlock } from "@/supabase/functions/plan-by-voice/reply";
import { addDays, daysBetween, isDay, type Day } from "./dates";
import { MORNING, type Span } from "./day-plan";
import type { Rows } from "./day-rows";
import { planOf } from "./day-view";
import { endAfter, fromClock, fromEndClock, MINUTES_IN_DAY } from "./time";

/** Something that was said, until the person agrees with it. */
export type Draft = {
  id: string;
  name: string;
  day: Day;
  /** Null when no time was said. Hourfold asks for it then. */
  time: Span | null;
  /** In minutes. Also there without a time. */
  length: number;
  /** No length was said, so this one is a guess. */
  isGuessed: boolean;
};

type Now = { today: Day; minute: number };
type Plan = Span & { name: string };

const USUAL_LENGTH = 60;

/** The end of something this long, as far as one block can go. */
const endOfLength = (start: number, length: number) => {
  const end = start + length;
  const isTooLong = end > MINUTES_IN_DAY && endAfter(start, end - MINUTES_IN_DAY) === null;
  return isTooLong ? MINUTES_IN_DAY : end;
};

export function draftFrom(heard: HeardBlock, now: Now): Draft {
  const start = heard.start === null ? null : fromClock(heard.start);
  const said = heard.end === null ? null : fromEndClock(heard.end);
  const minutes = heard.minutes ?? USUAL_LENGTH;
  const time =
    start === null
      ? null
      : {
          start,
          end: (said !== null ? endAfter(start, said) : null) ?? endOfLength(start, minutes),
        };
  const length = time ? time.end - time.start : minutes;
  const hasPassed = time !== null && time.start < now.minute;
  return {
    id: crypto.randomUUID(),
    name: heard.name,
    day: isDay(heard.date) ? heard.date : hasPassed ? addDays(now.today, 1) : now.today,
    time,
    length,
    isGuessed: !heard.lengthGiven && length === USUAL_LENGTH,
  };
}

const overlaps = (a: Span, b: Span) => a.start < b.end && a.end > b.start;

const moved = <T extends Span>(plan: T, days: number): T => ({
  ...plan,
  start: plan.start + days * MINUTES_IN_DAY,
  end: plan.end + days * MINUTES_IN_DAY,
});

/**
 * What is planned around a day, counted from its midnight, so that a night
 * which runs on from the day before counts too.
 */
export function plansAround(day: Day, rows: Rows, drafts: Draft[]): Plan[] {
  const saved = Object.values(rows.blocks).flatMap((block) => {
    const plan = planOf(block);
    return plan && !block.deleted_at && !block.skipped
      ? [{ day: block.day, name: block.name, time: plan }]
      : [];
  });
  return [...saved, ...drafts].flatMap(({ day: on, name, time }) => {
    const days = daysBetween(day, on);
    return time && Math.abs(days) <= 1 ? [{ ...moved(time, days), name }] : [];
  });
}

/** The first plan that is in the way. */
export const clashOf = (time: Span, plans: Plan[]) =>
  [...plans].sort((a, b) => a.start - b.start).find((plan) => overlaps(plan, time)) ?? null;

const QUARTER = 15;

/** The first time from `from` that is free for this long, before midnight. */
export function nextFree(from: number, length: number, plans: Plan[]): number | null {
  let start = Math.ceil(from / QUARTER) * QUARTER;
  while (start + length <= MINUTES_IN_DAY) {
    const inTheWay = clashOf({ start, end: start + length }, plans);
    if (!inTheWay) return start;
    start = Math.ceil(inTheWay.end / QUARTER) * QUARTER;
  }
  return null;
}

/** From where to look for free time on a day. Null when the day is over. */
export function firstMinute(day: Day, now: Now) {
  if (day < now.today) return null;
  return day === now.today ? Math.max(MORNING, now.minute) : MORNING;
}

const APART = 120;

/** Up to three free times on a day, some hours apart, to choose from. */
export function freeTimes(day: Day, length: number, plans: Plan[], now: Now): number[] {
  const times: number[] = [];
  let from = firstMinute(day, now);
  while (from !== null && times.length < 3) {
    const start = nextFree(from, length, plans);
    if (start === null) break;
    times.push(start);
    from = start + Math.max(length, APART);
  }
  return times;
}

export const isOver = ({ day, time }: Draft, now: Now) =>
  day < now.today || (day === now.today && time !== null && time.end <= now.minute);
