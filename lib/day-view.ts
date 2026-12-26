import { addDays, dayAndMonth, type Day } from "./dates";
import { placeSideBySide, type Span } from "./day-plan";
import type { BlockRow, RecordingRow, Rows } from "./day-rows";
import { endOf, partOn, startOf, type Moment } from "./moments";
import { duration, MINUTES_IN_DAY, toClock, toEndField } from "./time";

/** Shorter than this, nobody needs to explain a gap. */
const WORTH_FILLING = 15;

export type Part = Span & { recording: RecordingRow; minutes: number; isLive: boolean };

/** A block with everything that happened on it, seen from one day. */
export type Entry = {
  day: Day;
  block: BlockRow;
  /** The part of the plan on this day. Null without one. */
  plan: Span | null;
  /** All of the plan, counted from the day it starts, so it can end past 1440. */
  wholePlan: Span | null;
  /** What was recorded on this day. */
  parts: Part[];
  /** Everything that was recorded on it, also after midnight. */
  recordings: RecordingRow[];
  minutes: number;
  isRunning: boolean;
};

export type DayNow = {
  moment: Moment;
  today: Day;
  /** Minutes after midnight. */
  minute: number;
};

/** The plan of a block, counted from the start of its own day. */
export const planOf = ({ plan_start, plan_end }: BlockRow): Span | null =>
  plan_start !== null && plan_end !== null ? { start: plan_start, end: plan_end } : null;

/** The part of a plan that falls on this day, or null. */
export function planOn(day: Day, block: BlockRow): Span | null {
  const plan = planOf(block);
  if (!plan) return null;
  if (block.day === day) return { ...plan, end: Math.min(plan.end, MINUTES_IN_DAY) };
  return plan.end > MINUTES_IN_DAY && addDays(block.day, 1) === day
    ? { start: 0, end: plan.end - MINUTES_IN_DAY }
    : null;
}

/** Whether all of a plan is over, also when it ends on the next day. */
export function isPlanOver(block: BlockRow, now: DayNow) {
  const plan = planOf(block);
  if (!plan) return false;
  return plan.end > MINUTES_IN_DAY
    ? isPast(addDays(block.day, 1), plan.end - MINUTES_IN_DAY, now)
    : isPast(block.day, plan.end, now);
}

/** When something starts and ends, with the date of what is on the next day. */
export function timesOn(day: Day, { start, end }: Span) {
  const next = ` on ${dayAndMonth(addDays(day, 1))}`;
  return {
    from: start >= MINUTES_IN_DAY ? toClock(start - MINUTES_IN_DAY) + next : toClock(start),
    to: toEndField(end) + (end > MINUTES_IN_DAY ? next : ""),
  };
}

/** When a plan starts and ends, with the date of the one on another day. */
export function planTimes({ day, block }: Entry, plan: Span) {
  if (day === block.day) return timesOn(day, plan);
  return {
    from: `${toClock(plan.start)} on ${dayAndMonth(block.day)}`,
    to: toEndField(plan.end),
  };
}

/** The blocks that have a plan or recorded time on this day. */
export function entriesOn(rows: Rows, day: Day, now: DayNow): Entry[] {
  const byBlock = new Map<string, RecordingRow[]>();
  for (const recording of Object.values(rows.recordings)) {
    if (recording.deleted_at) continue;
    const list = byBlock.get(recording.block_id);
    if (list) list.push(recording);
    else byBlock.set(recording.block_id, [recording]);
  }
  const entries: Entry[] = [];
  for (const block of Object.values(rows.blocks)) {
    if (block.deleted_at) continue;
    const recordings = (byBlock.get(block.id) ?? []).sort(
      (a, b) => startOf(a) - startOf(b),
    );
    const parts = recordings.flatMap((recording) => {
      const part = partOn(day, recording, now.moment);
      return part ? [{ ...part, recording }] : [];
    });
    const plan = planOn(day, block);
    if (block.day !== day && !plan && !parts.length) continue;
    entries.push({
      day,
      block,
      plan,
      wholePlan: planOf(block),
      parts,
      recordings,
      minutes:
        recordings.reduce((sum, r) => sum + endOf(r, now.moment) - startOf(r), 0) / 60_000,
      isRunning: recordings.some(({ ended_at }) => ended_at === null),
    });
  }
  return entries;
}

const isPast = (day: Day, minute: number, now: DayNow) =>
  day < now.today || (day === now.today && minute <= now.minute);

/** Planned, over by now, and nobody has said what happened. */
export const isUnanswered = (entry: Entry, now: DayNow) =>
  entry.plan !== null &&
  !entry.recordings.length &&
  !entry.block.skipped &&
  isPlanOver(entry.block, now);

/** Plans that still count for the time ahead. */
export const plansAhead = (entries: Entry[]) =>
  entries.flatMap(({ plan, block, recordings, isRunning }) =>
    plan && !block.skipped && (!recordings.length || isRunning) ? [plan] : [],
  );

/** Stretches between recorded times that nothing explains. */
export function gapsOn(
  day: Day,
  entries: Entry[],
  blanks: Span[],
  now: DayNow,
): Span[] {
  if (day > now.today) return [];
  const known: Span[] = entries.flatMap((entry) => {
    const { plan, block, parts, recordings } = entry;
    const isAnswered =
      plan &&
      !recordings.length &&
      isPast(day, plan.end, now) &&
      (block.skipped || isUnanswered(entry, now));
    return isAnswered ? [plan] : parts;
  });
  if (!known.length) return [];
  known.push(...blanks);
  if (day === now.today) {
    known.push({ start: now.minute, end: now.minute });
  }
  known.sort((a, b) => a.start - b.start);
  const gaps: Span[] = [];
  let reached = known[0]!.end;
  for (const { start, end } of known) {
    if (start - reached >= WORTH_FILLING) gaps.push({ start: reached, end: start });
    reached = Math.max(reached, end);
  }
  return gaps;
}

/** Time after midnight belongs to the evening before it until noon, at most. */
const LATEST = 12 * 60;

/**
 * A block on the day it starts, with all of its plan and what was recorded on it
 * past midnight, where the minutes keep counting. On the next day, it stays the
 * part of that day.
 */
function pastMidnight(entry: Entry, now: DayNow): Entry {
  const { day, block, wholePlan } = entry;
  if (day !== block.day) return entry;
  const parts = entry.recordings.flatMap((recording): Part[] => {
    const evening = partOn(day, recording, now.moment);
    const night = partOn(addDays(day, 1), recording, now.moment);
    // A timer that ran on into the next day was most likely forgotten.
    if (!night || night.end > LATEST) return evening ? [{ ...evening, recording }] : [];
    const start = night.start + MINUTES_IN_DAY;
    const end = night.end + MINUTES_IN_DAY;
    if (evening) {
      const minutes = evening.minutes + night.minutes;
      return [{ start: evening.start, end, minutes, isLive: night.isLive, recording }];
    }
    return wholePlan && start < wholePlan.end ? [{ ...night, start, end, recording }] : [];
  });
  return { ...entry, plan: wholePlan, parts };
}

/** One rectangle on the timeline. */
export type Box = Span & {
  key: string;
  entry: Entry;
  kind: "plan" | "recorded";
  /** Recorded, and still going on. */
  isLive: boolean;
  column: number;
  columns: number;
  /** The words at the right, such as "50m" or "not recorded". */
  note: string;
  isOver: boolean;
  /** The same for a screen reader. */
  spoken: string;
  /** Recorded time that shows as colour inside the plan. */
  inside: Part[];
};

const touches = (plan: Span, part: Span) =>
  part.start < plan.end && part.end > plan.start;

/**
 * Every colour stays in its own box, so time outside a plan gets one too. A block
 * that goes on after midnight has a box that ends past 1440.
 */
export function boxesFor(shown: Entry[], now: DayNow): Box[] {
  const entries = shown.map((entry) => pastMidnight(entry, now));
  type Item = Span & { entry: Entry; part?: Part; drawnAtLeast?: number };
  const items: Item[] = entries.flatMap((entry) => {
    const { plan, parts } = entry;
    return [
      ...(plan ? [{ entry, ...plan }] : []),
      ...parts
        .filter((part) => !plan || !touches(plan, part))
        .map((part) => ({
          entry,
          part,
          start: part.start,
          end: part.end,
          // Room for one line of text.
          drawnAtLeast: part.isLive ? 20 : undefined,
        })),
    ];
  });

  const boxes = placeSideBySide(items).map(({ span, column, columns }): Box => {
    const { entry, part, start, end } = span;
    const base = { entry, start, end, column, columns };
    return part
      ? recordedBox(base, part, part.isLive ? "recording" : words(part.minutes, false))
      : planBox(base, now);
  });

  return [...boxes, ...timeAround(entries, items)].sort((a, b) => a.start - b.start);
}

type Base = Pick<Box, "entry" | "start" | "end" | "column" | "columns">;

const words = (minutes: number, isRunning: boolean) =>
  duration(isRunning ? Math.floor(minutes + 0.01) : Math.round(minutes));

function recordedBox(
  base: Base,
  part: Part,
  note: string,
  place: "alone" | "before" | "after" = "alone",
): Box {
  const isLive = part.isLive && place !== "before";
  return {
    ...base,
    key: `${part.recording.id} ${place}`,
    kind: "recorded",
    isLive,
    note,
    isOver: false,
    spoken: isLive ? "recording" : `done, ${note}`,
    inside: [],
  };
}

function planBox(base: Base, now: DayNow): Box {
  const { entry } = base;
  const { recordings, parts, isRunning, minutes, block } = entry;
  const plan = entry.plan!;
  const inside = parts.filter((part) => touches(plan, part));
  const whole = entry.wholePlan!;
  const extra = minutes - (whole.end - whole.start);
  // After midnight there can be nothing, while the evening before has it all.
  const isElsewhere =
    !inside.length && (parts.length > 0 || entry.day === block.day);
  const over = inside.length ? (isRunning ? Math.floor(extra + 0.01) : Math.round(extra)) : 0;
  const overWords = over > 0 ? `, ${duration(over)} over` : "";

  let note = "";
  if (recordings.length && isElsewhere) {
    const first = parts[0];
    note = `${isRunning ? "recording" : "done"} at ${first ? toClock(first.start) : "another time"}`;
  } else if (isRunning) note = `recording${overWords}`;
  else if (recordings.length) note = `${words(minutes, false)}${overWords}`;
  else if (block.skipped) note = "skipped";
  else if (isUnanswered(entry, now)) note = "not recorded";

  return {
    ...base,
    key: `${block.id} plan`,
    kind: "plan",
    isLive: false,
    note,
    isOver: over > 0,
    spoken:
      recordings.length && !isRunning && !isElsewhere
        ? `done, ${note}`
        : note || "planned",
    inside,
  };
}

/** 15 minutes or more before or after a plan, as far as that time is free. */
function timeAround(entries: Entry[], items: (Span & { entry: Entry })[]): Box[] {
  return entries.flatMap((entry) => {
    const { plan, parts } = entry;
    if (!plan) return [];
    const others = items.filter((item) => item.entry !== entry);
    return parts
      .filter((part) => touches(plan, part))
      .flatMap((part) => {
        const around: Box[] = [];
        const alone = { entry, column: 0, columns: 1 };

        const isTakenAfter = others.some(
          ({ start, end }) => start <= plan.end && end > plan.end,
        );
        const until = Math.min(
          part.end,
          ...others.filter(({ start }) => start >= plan.end).map(({ start }) => start),
        );
        if (!isTakenAfter && until - plan.end >= WORTH_FILLING) {
          const note = `${duration(part.end - plan.end)} past plan`;
          around.push(
            recordedBox({ ...alone, start: plan.end, end: until }, part, note, "after"),
          );
        }

        const isTakenBefore = others.some(
          ({ start, end }) => start < plan.start && end > plan.start,
        );
        const from = Math.max(
          part.start,
          ...others.filter(({ end }) => end <= plan.start).map(({ end }) => end),
        );
        if (!isTakenBefore && plan.start - from >= WORTH_FILLING) {
          const note = `${duration(plan.start - part.start)} early`;
          around.push(
            recordedBox({ ...alone, start: from, end: plan.start }, part, note, "before"),
          );
        }
        return around;
      });
  });
}
