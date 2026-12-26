import { describe, expect, it } from "vitest";
import { mergeRows, noRows, type BlockRow, type RecordingRow } from "./day-rows";
import {
  boxesFor,
  entriesOn,
  gapsOn,
  isUnanswered,
  planTimes,
  plansAhead,
} from "./day-view";

const DAY = "2026-12-22";
const clock = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours! * 60 + minutes!;
};
const at = (time: string, day = DAY) => `${day}T${time}:00Z`;
const now = { moment: Date.parse(at("14:20")), today: DAY, minute: clock("14:20") };

type Told = {
  name: string;
  plan?: string;
  /** "now" as an end is a running timer. */
  did?: string[];
  skipped?: boolean;
  day?: string;
};

/** One line for each block: "Read", plan "09:00-10:00", did ["09:05-10:10"]. */
function dayOf(...told: Told[]) {
  const blocks: BlockRow[] = [];
  const recordings: RecordingRow[] = [];
  const saved = { updated_at: "1", deleted_at: null };
  for (const { name, plan, did = [], skipped = false, day = DAY } of told) {
    const [start, end] = plan?.split("-").map(clock) ?? [];
    blocks.push({
      ...saved,
      id: name,
      day,
      name,
      project_id: null,
      area_id: null,
      task_id: null,
      plan_start: start ?? null,
      plan_end: end ?? null,
      skipped,
    });
    for (const [i, times] of did.entries()) {
      const [from, to] = times.split("-") as [string, string];
      const next = to < from ? DAY : day;
      recordings.push({
        ...saved,
        id: `${name} ${i}`,
        block_id: name,
        started_at: at(from, day),
        ended_at: to === "now" ? null : at(to, next),
        time_zone: "UTC",
      });
    }
  }
  return entriesOn(mergeRows(noRows, { blocks, recordings }), DAY, now);
}

const drawn = (...told: Told[]) =>
  boxesFor(dayOf(...told), now).map(
    ({ entry, start, end, kind, note }) =>
      `${entry.block.name} ${kind} ${start / 60}-${end / 60} ${note}`.trim(),
  );

describe("boxesFor", () => {
  it("draws the states of a plan", () => {
    expect(
      drawn(
        { name: "Read", plan: "09:00-10:00", did: ["09:00-09:50"] },
        { name: "Mail", plan: "10:00-11:00", did: ["10:00-11:10"] },
        { name: "Walk", plan: "11:30-12:00", skipped: true },
        { name: "Lunch", plan: "12:00-13:00" },
        { name: "Build", plan: "14:00-15:00", did: ["14:00-now"] },
        { name: "Cook", plan: "18:00-19:00" },
      ),
    ).toEqual([
      "Read plan 9-10 50m",
      "Mail plan 10-11 1h 10m, 10m over",
      "Walk plan 11.5-12 skipped",
      "Lunch plan 12-13 not recorded",
      "Build plan 14-15 recording",
      "Cook plan 18-19",
    ]);
  });

  it("gives time outside a plan its own box from 15 minutes", () => {
    expect(drawn({ name: "Read", plan: "09:00-10:00", did: ["08:30-10:30"] })).toEqual([
      "Read recorded 8.5-9 30m early",
      "Read plan 9-10 2h, 1h over",
      "Read recorded 10-10.5 30m past plan",
    ]);
    expect(drawn({ name: "Read", plan: "09:00-10:00", did: ["08:50-10:10"] })).toHaveLength(1);
  });

  it("only uses the free time after a plan", () => {
    expect(
      drawn(
        { name: "Read", plan: "09:00-10:00", did: ["09:00-11:00"] },
        { name: "Mail", plan: "10:30-12:00" },
      ),
    ).toEqual([
      "Read plan 9-10 2h, 1h over",
      "Read recorded 10-10.5 1h past plan",
      "Mail plan 10.5-12 not recorded",
    ]);
    expect(
      drawn(
        { name: "Read", plan: "09:00-10:00", did: ["09:00-11:00"] },
        { name: "Mail", plan: "10:00-12:00" },
      ),
    ).toHaveLength(2);
  });

  it("draws time done elsewhere, and time that was not planned", () => {
    expect(
      drawn(
        { name: "Read", plan: "09:00-10:00", did: ["12:00-12:30"] },
        { name: "Call", did: ["10:00-10:20"] },
        { name: "Tidy", did: ["14:00-now"] },
      ),
    ).toEqual([
      "Read plan 9-10 done at 12:00",
      `Call recorded 10-${clock("10:20") / 60} 20m`,
      "Read recorded 12-12.5 30m",
      `Tidy recorded 14-${clock("14:20") / 60} recording`,
    ]);
  });

  it("shows what went on after midnight on the next day", () => {
    const night = { name: "Film", plan: "23:00-24:00", did: ["23:00-00:45"], day: "2026-12-21" };
    expect(drawn(night)).toEqual(["Film recorded 0-0.75 45m"]);
  });

  it("puts recorded time beside a plan it overlaps", () => {
    const boxes = boxesFor(
      dayOf({ name: "Read", plan: "09:00-10:00" }, { name: "Call", did: ["09:30-09:50"] }),
      now,
    );
    expect(boxes.map(({ column, columns }) => [column, columns])).toEqual([
      [0, 2],
      [1, 2],
    ]);
  });
});

describe("a plan over midnight", () => {
  const EVENING = "2026-12-21";
  const NIGHT = DAY;
  const film = (did: [string, string | null][] = [], skipped = false) => {
    const saved = { updated_at: "1", deleted_at: null };
    return mergeRows(noRows, {
      blocks: [
        {
          ...saved,
          id: "Film",
          name: "Film",
          day: EVENING,
          project_id: null,
          area_id: null,
          task_id: null,
          plan_start: clock("21:30"),
          plan_end: clock("25:00"),
          skipped,
        },
      ],
      recordings: did.map(([started_at, ended_at], i) => ({
        ...saved,
        id: String(i),
        block_id: "Film",
        started_at,
        ended_at,
        time_zone: "UTC",
      })),
    });
  };
  const on = (day: string, rows = film(), then = now) =>
    boxesFor(entriesOn(rows, day, then), then).map(({ entry, start, end, note }) => {
      const { from, to } = planTimes(entry, entry.wholePlan!);
      return `${start / 60}-${end / 60} ${from}-${to} ${note}`.trim();
    });
  const nowAt = (time: string) => ({
    moment: Date.parse(at(time)),
    today: DAY,
    minute: clock(time),
  });

  it("shows on both days, and on no other", () => {
    expect(on(EVENING)).toEqual(["21.5-25 21:30-01:00 on 22 Dec not recorded"]);
    expect(on(NIGHT)).toEqual(["0-1 21:30 on 21 Dec-01:00 not recorded"]);
    expect(entriesOn(film(), "2026-12-20", now)).toEqual([]);
    expect(entriesOn(film(), "2026-12-23", now)).toEqual([]);
  });

  it("only asks what happened once all of it is over", () => {
    for (const [time, isAsked] of [
      ["00:59", false],
      ["01:00", true],
    ] as const) {
      const then = nowAt(time);
      for (const day of [EVENING, NIGHT]) {
        const [entry] = entriesOn(film(), day, then);
        expect(isUnanswered(entry!, then)).toBe(isAsked);
      }
    }
  });

  it("measures what was done against all of it", () => {
    const whole = film([[at("21:30", EVENING), at("01:00")]]);
    expect(on(EVENING, whole)).toEqual(["21.5-25 21:30-01:00 on 22 Dec 3h 30m"]);
    expect(on(NIGHT, whole)).toEqual(["0-1 21:30 on 21 Dec-01:00 3h 30m"]);

    const early = film([[at("21:30", EVENING), at("23:00", EVENING)]]);
    expect(on(NIGHT, early)).toEqual(["0-1 21:30 on 21 Dec-01:00 1h 30m"]);
  });

  it("draws what was recorded after midnight on the evening too", () => {
    const inside = (...did: [string, string | null][]) =>
      boxesFor(entriesOn(film(did), EVENING, now), now).map((box) =>
        box.inside.map(({ start, end }) => `${start / 60}-${end / 60}`),
      );
    expect(inside([at("21:30", EVENING), at("23:00", EVENING)], [at("00:15"), at("00:45")]))
      .toEqual([["21.5-23", "24.25-24.75"]]);
    expect(on(EVENING, film([[at("21:30", EVENING), at("01:30")]]))).toEqual([
      "21.5-25 21:30-01:00 on 22 Dec 4h, 30m over",
      "25-25.5 21:30-01:00 on 22 Dec 30m past plan",
    ]);
    // Done the next morning, or a timer that nobody stopped.
    expect(on(EVENING, film([[at("09:00"), at("10:00")]]))).toEqual([
      "21.5-25 21:30-01:00 on 22 Dec done at another time",
    ]);
    expect(inside([at("21:30", EVENING), null])).toEqual([["21.5-24"]]);
  });

  it("leaves nothing to fill in under it", () => {
    const rows = film([], true);
    expect(gapsOn(EVENING, entriesOn(rows, EVENING, now), [], now)).toEqual([]);
    expect(gapsOn(NIGHT, entriesOn(rows, NIGHT, now), [], now)).toEqual([
      { start: 60, end: now.minute },
    ]);
  });
});

describe("gapsOn", () => {
  const gaps = (told: Told[], blanks: string[] = [], at = now) =>
    gapsOn(
      DAY,
      dayOf(...told),
      blanks.map((blank) => {
        const [start, end] = blank.split("-").map(clock);
        return { start: start!, end: end! };
      }),
      at,
    ).map(({ start, end }) => [start / 60, end / 60]);

  it("finds time between recordings and up to now", () => {
    expect(
      gaps([
        { name: "Read", did: ["09:00-10:00"] },
        { name: "Mail", did: ["10:10-11:00"] },
        { name: "Lunch", did: ["12:00-13:00"] },
      ]),
    ).toEqual([
      [11, 12],
      [13, clock("14:20") / 60],
    ]);
  });

  it("asks about a past plan itself, not about the time under it", () => {
    expect(
      gaps([
        { name: "Read", did: ["09:00-10:00"] },
        { name: "Mail", plan: "10:00-12:00" },
        { name: "Walk", plan: "12:00-14:00", skipped: true },
        { name: "Cook", plan: "14:00-15:00" },
      ]),
    ).toEqual([[14, clock("14:20") / 60]]);
  });

  it("leaves blank time alone, and asks about a late evening too", () => {
    const read = { name: "Read", did: ["09:00-10:00"] };
    expect(gaps([read], ["10:00-14:20"])).toEqual([]);
    const late = { ...now, minute: clock("23:30") };
    expect(gaps([read], [], late)).toEqual([[10, 23.5]]);
  });

  it("says nothing before the first thing of the day", () => {
    expect(gaps([])).toEqual([]);
    expect(gaps([{ name: "Cook", plan: "18:00-19:00" }])).toEqual([]);
  });
});

it("knows which plans are open", () => {
  const entries = dayOf(
    { name: "Read", plan: "09:00-10:00" },
    { name: "Mail", plan: "10:00-11:00", did: ["10:00-10:30"] },
    { name: "Build", plan: "14:00-15:00", did: ["14:00-now"] },
    { name: "Cook", plan: "18:00-19:00" },
    { name: "Swim", plan: "20:00-21:00", skipped: true },
  );
  expect(entries.filter((entry) => isUnanswered(entry, now)).map((e) => e.block.name)).toEqual([
    "Read",
  ]);
  expect(plansAhead(entries).map(({ start }) => start / 60)).toEqual([9, 14, 18]);
});
