import type { Day } from "./dates";
import type { BlockRow, Rows } from "./day-rows";
import type { Span } from "./day-plan";
import { entriesOn, gapsOn, isUnanswered, type DayNow, type Entry } from "./day-view";
import { AS_PLANNED, progressOf, type Progress } from "./progress";
import { duration } from "./time";

/** Smaller changes to one block are not worth telling. */
const WORTH_TELLING = 5;
const MOST_CHANGES = 5;

/** The time on one project, one area, or on everything without a label. */
export type ReportRow = {
  /** Null for time without a label. */
  key: string | null;
  name: string;
  planned: number;
  recorded: number;
  /** "15m less", "10m more", "as planned" or "unplanned". */
  words: string;
  isOver: boolean;
  /** Named in the sentence at the top. */
  isNamed: boolean;
};

export type BlockChange = {
  block: BlockRow;
  /** What was planned and done, in words. */
  about: string;
  words: string;
  isOver: boolean;
};

export type DayTotal = { day: Day; planned: number; recorded: number };

export type Report = {
  /** What stands out, in one sentence. */
  finding: string;
  planned: number;
  recorded: number;
  /** The part of the recorded time that was not planned. */
  unplanned: number;
  notRecorded: number;
  /** How much of the plan was done, on the days up to today. */
  progress: Progress;
  /** The first day with time to fill in. */
  fillIn: Day | null;
  rows: ReportRow[];
  days: DayTotal[];
  changes: BlockChange[];
};

/**
 * How much of a plan counts by now. A plan that is still going on counts as far
 * as it got, so the comparison is fair in the middle of a day.
 */
function plannedSoFar({ block, plan, recordings }: Entry, now: DayNow) {
  if (!plan || block.day > now.today) return 0;
  if (block.day < now.today) return plan.end - plan.start;
  const isAnswered = recordings.some(({ ended_at }) => ended_at !== null);
  const reached = isAnswered ? plan.end : Math.min(plan.end, now.minute);
  return Math.max(0, reached - plan.start);
}

const minutesIn = (entry: Entry) =>
  entry.parts.reduce((sum, { minutes }) => sum + minutes, 0);
const add = (numbers: number[]) => numbers.reduce((sum, number) => sum + number, 0);

type Label = { key: string | null; name: string };

/** Compares plan and reality over one or more days. */
export function reportOn({
  rows,
  days,
  dayEnd,
  now,
  labelOf,
}: {
  rows: Rows;
  days: Day[];
  /** The end of the person's own day, in minutes after midnight. */
  dayEnd: number;
  now: DayNow;
  labelOf: (block: BlockRow) => Label;
}): Report {
  const byDay = days.map((day) => ({ day, entries: entriesOn(rows, day, now) }));

  const sums = new Map<
    string | null,
    Label & { planned: number; recorded: number; isFromPlan: boolean }
  >();
  let unplanned = 0;
  for (const entry of byDay.flatMap(({ entries }) => entries)) {
    const label = labelOf(entry.block);
    const sum = sums.get(label.key) ?? {
      ...label,
      planned: 0,
      recorded: 0,
      isFromPlan: false,
    };
    sums.set(label.key, sum);
    const recorded = minutesIn(entry);
    sum.planned += plannedSoFar(entry, now);
    sum.recorded += recorded;
    if (entry.block.plan_start === null) unplanned += recorded;
    else sum.isFromPlan = true;
  }
  const compared = [...sums.values()]
    .map((sum) => ({
      ...sum,
      planned: Math.round(sum.planned),
      recorded: Math.round(sum.recorded),
    }))
    .filter(({ planned, recorded }) => planned || recorded)
    .sort((a, b) => b.recorded - a.recorded || b.planned - a.planned);
  const { finding, named } = findingFrom(compared, days.length > 1 ? 30 : 15);

  const toFillIn = byDay.map(({ day, entries }) => {
    const blanks: Span[] = Object.values(rows.blank_times)
      .filter((blank) => blank.day === day && !blank.deleted_at)
      .map(({ from_minute, to_minute }) => ({ start: from_minute, end: to_minute }));
    const open = [
      ...gapsOn(day, entries, blanks, dayEnd, now),
      ...entries.flatMap((entry) => (isUnanswered(entry, now) ? [entry.plan!] : [])),
    ];
    return { day, minutes: add(open.map(({ start, end }) => end - start)) };
  });

  return {
    finding,
    planned: add(compared.map(({ planned }) => planned)),
    recorded: add(compared.map(({ recorded }) => recorded)),
    unplanned: Math.round(unplanned),
    notRecorded: add(toFillIn.map(({ minutes }) => minutes)),
    progress: progressOf(
      byDay.flatMap(({ day, entries }) => (day > now.today ? [] : entries)),
    ),
    fillIn: toFillIn.find(({ minutes }) => minutes)?.day ?? null,
    rows: compared.map(({ isFromPlan, ...row }) => ({
      ...row,
      ...(row.planned
        ? difference(row.recorded - row.planned)
        : // Late work can go on after midnight, on a day without its plan.
          { words: isFromPlan ? "from another day" : "unplanned", isOver: false }),
      isNamed: named.includes(row.key),
    })),
    days: byDay.map(({ day, entries }) => ({
      day,
      planned: Math.round(add(entries.map((entry) => plannedSoFar(entry, now)))),
      recorded: Math.round(add(entries.map(minutesIn))),
    })),
    changes: changesIn(
      byDay.flatMap(({ day, entries }) =>
        entries.filter(({ block }) => block.day === day),
      ),
    ),
  };
}

function difference(minutes: number) {
  if (Math.abs(minutes) < AS_PLANNED) return { words: "as planned", isOver: false };
  const isOver = minutes > 0;
  return { words: `${duration(Math.abs(minutes))} ${isOver ? "more" : "less"}`, isOver };
}

type Compared = Label & { planned: number; recorded: number };

function findingFrom(
  rows: Compared[],
  worthNaming: number,
): { finding: string; named: (string | null)[] } {
  const recorded = add(rows.map((row) => row.recorded));
  const planned = add(rows.map((row) => row.planned));
  if (!recorded) return { finding: "Nothing recorded yet", named: [] };
  if (!planned) {
    const { key, name } = rows[0]!;
    return {
      finding:
        key === null
          ? "Most of your time has no label"
          : `Most of your time went to ${name}`,
      named: key === null ? [] : [key],
    };
  }

  const over = (row: Compared) => row.recorded - row.planned;
  const sorted = rows
    .filter((row) => row.planned && row.key !== null)
    .sort((a, b) => over(b) - over(a));
  const [most, least] = [sorted[0], sorted.at(-1)];
  const more = most && over(most) >= worthNaming ? most : null;
  const less = least && -over(least) >= worthNaming ? least : null;
  const moreWords =
    more && `${more.name} took ${duration(over(more))} more than you planned`;
  if (more && less) {
    return {
      finding: `${moreWords}, and ${less.name} got ${duration(-over(less))} less`,
      named: [more.key, less.key],
    };
  }
  if (more) return { finding: moreWords!, named: [more.key] };
  if (less) {
    return {
      finding: `${less.name} got ${duration(-over(less))} less than you planned`,
      named: [less.key],
    };
  }

  // No project or area stands out. What has no label can still be far off.
  const total = recorded - planned;
  if (Math.abs(total) >= worthNaming) {
    const words = total > 0 ? "more" : "less";
    return {
      finding: `You recorded ${duration(Math.abs(total))} ${words} than you planned`,
      named: [],
    };
  }
  const isClose = rows.every((row) => Math.abs(over(row)) < worthNaming);
  return {
    finding: isClose
      ? "You stayed close to your plan"
      : "You recorded about as much time as you planned",
    named: [],
  };
}

/** The blocks that turned out most different from the plan. */
function changesIn(entries: Entry[]): BlockChange[] {
  return entries
    .filter(
      ({ recordings, block, isRunning }) =>
        !isRunning && (recordings.length > 0 || block.skipped),
    )
    .map((entry) => {
      const length = entry.plan ? entry.plan.end - entry.plan.start : 0;
      return { entry, length, change: Math.round(entry.minutes - length) };
    })
    .filter(({ change }) => Math.abs(change) >= WORTH_TELLING)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, MOST_CHANGES)
    .map(({ entry, length, change }) => {
      const { block, plan, minutes, recordings } = entry;
      if (!plan) {
        return {
          block,
          about: "Not in your plan",
          words: duration(change),
          isOver: false,
        };
      }
      const did = recordings.length ? `did ${duration(Math.round(minutes))}` : "skipped";
      return {
        block,
        about: `Planned ${duration(length)}, ${did}`,
        ...difference(change),
      };
    });
}

/** "5:45" */
export const hoursAndMinutes = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
