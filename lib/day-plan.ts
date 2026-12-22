import { duration, MINUTES_IN_DAY, toClock } from "./time";

/** Part of a day, in minutes after midnight. */
export type Span = { start: number; end: number };

const byStart = (a: Span, b: Span) => a.start - b.start || a.end - b.end;

export const lengthOf = (spans: Span[]) =>
  spans.reduce((total, { start, end }) => total + end - start, 0);

/** Minutes between `from` and `to` that the spans cover, counting overlaps once. */
export function covered(spans: Span[], from: number, to: number) {
  let total = 0;
  let reached = from;
  for (const span of [...spans].sort(byStart)) {
    const start = Math.max(span.start, reached);
    const end = Math.min(span.end, to);
    if (end > start) {
      total += end - start;
      reached = end;
    }
  }
  return total;
}

/** The two lines of the strip on Today. `now` is in minutes after midnight. */
export function timeLeft(now: number, day: Span, plans: Span[]) {
  const planned = covered(plans, Math.max(now, day.start), day.end);
  const passed = Math.max(0, Math.min(1, (now - day.start) / (day.end - day.start)));

  if (now < day.start) {
    return {
      passed,
      main: `Your day starts in ${duration(day.start - now)}`,
      detail: `${duration(day.end - day.start)} long, ${
        planned ? `${duration(planned)} planned` : "nothing planned yet"
      }`,
    };
  }
  if (now >= day.end) {
    return {
      passed,
      main: "Your day is over",
      detail: `It ended at ${toClock(day.end)}`,
    };
  }
  const free = day.end - now - planned;
  return {
    passed,
    main: `${duration(day.end - now)} left today`,
    detail: planned
      ? `${duration(planned)} planned, ${free ? `${duration(free)} free` : "no free time"}`
      : "Nothing else planned",
  };
}

const HOUR = 60;

/** The next free hour, to suggest for a new block. */
export function freeHour(from: number, plans: Span[]): Span {
  let start = from;
  for (const plan of [...plans].sort(byStart)) {
    if (start < plan.end && start + HOUR > plan.start) start = plan.end;
  }
  return start + HOUR <= MINUTES_IN_DAY
    ? { start, end: start + HOUR }
    : { start: MINUTES_IN_DAY - HOUR, end: MINUTES_IN_DAY };
}

/** The whole hours a timeline shows: the person's day, stretched to fit blocks. */
export function hoursShown(day: Span, spans: Span[]) {
  const first = Math.min(day.start, ...spans.map(({ start }) => start));
  const last = Math.max(day.end, ...spans.map(({ end }) => end));
  return { first: Math.floor(first / 60), last: Math.ceil(last / 60) };
}

/** A block shorter than this is still drawn this tall, so it can be read. */
const DRAWN_AT_LEAST = 12;

/**
 * Puts spans in time order, and side by side where they overlap. Each one gets
 * its column and how many columns share the width there.
 */
export function placeSideBySide<T extends Span & { drawnAtLeast?: number }>(
  spans: T[],
) {
  const placed: { span: T; column: number; columns: number }[] = [];
  let group: typeof placed = [];
  let groupEnd = -1;
  const drawnEnd = ({ start, end, drawnAtLeast = DRAWN_AT_LEAST }: T) =>
    Math.max(end, start + drawnAtLeast);

  const finishGroup = () => {
    const columns = Math.max(0, ...group.map(({ column }) => column)) + 1;
    for (const item of group) item.columns = columns;
    placed.push(...group);
    group = [];
    groupEnd = -1;
  };

  for (const span of [...spans].sort(byStart)) {
    if (span.start >= groupEnd) finishGroup();
    const taken = new Set(
      group.filter((item) => drawnEnd(item.span) > span.start).map((item) => item.column),
    );
    let column = 0;
    while (taken.has(column)) column += 1;
    group.push({ span, column, columns: 1 });
    groupEnd = Math.max(groupEnd, drawnEnd(span));
  }
  finishGroup();
  return placed;
}

/** Where a dragged block lands: on a quarter of an hour, inside the limits. */
export function snapStart(start: number, length: number, limits: Span) {
  const snapped = Math.round(start / 15) * 15;
  return Math.max(limits.start, Math.min(limits.end - length, snapped));
}

/** The time to suggest after a click at `minute` on an empty part of the day. */
export function slotAt(minute: number, plans: Span[]): Span {
  const before = plans.filter(({ end }) => end <= minute).map(({ end }) => end);
  const after = plans.filter(({ start }) => start > minute).map(({ start }) => start);
  const start = Math.max(Math.floor(minute / 30) * 30, ...before);
  return { start, end: Math.min(start + HOUR, MINUTES_IN_DAY, ...after) };
}
