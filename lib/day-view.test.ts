import { describe, expect, it } from "vitest";
import { mergeRows, noRows, type BlockRow, type RecordingRow } from "./day-rows";
import { boxesFor, entriesOn, gapsOn, isUnanswered, plansAhead } from "./day-view";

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

describe("gapsOn", () => {
  const gaps = (told: Told[], blanks: string[] = [], dayEnd = "22:00") =>
    gapsOn(
      DAY,
      dayOf(...told),
      blanks.map((blank) => {
        const [start, end] = blank.split("-").map(clock);
        return { start: start!, end: end! };
      }),
      clock(dayEnd),
      now,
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

  it("leaves blank time alone, and the evening after the day has ended", () => {
    const read = { name: "Read", did: ["09:00-10:00"] };
    expect(gaps([read], ["10:00-14:20"])).toEqual([]);
    expect(gaps([read], [], "12:00")).toEqual([[10, 12]]);
    expect(gaps([read], [], "10:00")).toEqual([]);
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
