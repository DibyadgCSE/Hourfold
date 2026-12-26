import { describe, expect, it } from "vitest";
import {
  mergeRows,
  noRows,
  type BlankRow,
  type BlockRow,
  type RecordingRow,
} from "./day-rows";
import { reportOn } from "./report";

const DAY = "2026-12-22";
const YESTERDAY = "2026-12-21";
const clock = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours! * 60 + minutes!;
};
const at = (time: string, day = DAY) => `${day}T${time}:00Z`;
const nowAt = (time: string) => ({
  moment: Date.parse(at(time)),
  today: DAY,
  minute: clock(time),
});

type Told = {
  name: string;
  /** The id of an area. */
  on?: string;
  plan?: string;
  /** "now" as an end is a running timer. */
  did?: string;
  skipped?: boolean;
  day?: string;
};

function report(
  told: Told[],
  { time = "20:00", days = [DAY], blank = [] as BlankRow[] } = {},
) {
  const saved = { updated_at: "1", deleted_at: null };
  const blocks: BlockRow[] = [];
  const recordings: RecordingRow[] = [];
  for (const { name, on = null, plan, did, skipped = false, day = DAY } of told) {
    const [start, end] = plan?.split("-").map(clock) ?? [];
    blocks.push({
      ...saved,
      id: name,
      day,
      name,
      project_id: null,
      area_id: on,
      task_id: null,
      plan_start: start ?? null,
      plan_end: end ?? null,
      skipped,
    });
    if (!did) continue;
    const [from, to] = did.split("-") as [string, string];
    recordings.push({
      ...saved,
      id: name,
      block_id: name,
      started_at: at(from, day),
      ended_at: to === "now" ? null : at(to, to < from ? DAY : day),
      time_zone: "UTC",
    });
  }
  return reportOn({
    rows: mergeRows(noRows, { blocks, recordings, blank_times: blank }),
    days,
    now: nowAt(time),
    labelOf: ({ area_id }) => ({ key: area_id, name: area_id ?? "No label" }),
  });
}

describe("reportOn", () => {
  it("compares each label with its plan, longest first", () => {
    const { rows, planned, recorded, unplanned } = report([
      { name: "a", on: "Study", plan: "09:00-10:00", did: "09:00-10:20" },
      { name: "b", on: "Health", plan: "10:20-11:20", did: "10:20-11:22" },
      { name: "c", on: "Admin", plan: "12:00-13:00", skipped: true },
      { name: "d", did: "14:00-14:30" },
    ]);
    expect(rows.map(({ name, words, isOver }) => [name, words, isOver])).toEqual([
      ["Study", "20m more", true],
      ["Health", "as planned", false],
      ["No label", "unplanned", false],
      ["Admin", "1h less", false],
    ]);
    expect({ planned, recorded, unplanned }).toEqual({
      planned: 180,
      recorded: 172,
      unplanned: 30,
    });
  });

  it("counts today's plans only as far as they got", () => {
    const told = [
      { name: "going on", plan: "14:00-16:00", did: "14:00-now" },
      { name: "later", plan: "17:00-18:00" },
    ];
    expect(report(told, { time: "14:30" })).toMatchObject({ planned: 30, recorded: 30 });
    // Stopped early: all of its plan counts from then on.
    const stopped = [{ name: "short", plan: "14:00-16:00", did: "14:00-14:20" }];
    expect(report(stopped, { time: "14:30" }).planned).toBe(120);
  });

  it("says how much of the plan was done, without the days to come", () => {
    const told = [
      { name: "a", plan: "09:00-10:00", did: "09:00-10:30", day: YESTERDAY },
      { name: "b", plan: "21:00-22:00" },
      { name: "c", plan: "09:00-10:00", day: "2026-12-23" },
    ];
    const days = [YESTERDAY, DAY, "2026-12-23"];
    expect(report(told, { days }).progress).toMatchObject({
      planned: 120,
      done: 60,
      percent: 50,
    });
  });

  it("splits a plan over midnight between the days, and tells it once", () => {
    const told = [
      { name: "film", plan: "21:30-25:00", did: "21:30-00:30", day: YESTERDAY },
    ];
    const both = report(told, { days: [YESTERDAY, DAY] });
    expect(both).toMatchObject({ planned: 210, recorded: 180, unplanned: 0 });
    expect(both.progress).toMatchObject({ planned: 210, done: 180 });
    expect(both.days).toEqual([
      { day: YESTERDAY, planned: 150, recorded: 150 },
      { day: DAY, planned: 60, recorded: 30 },
    ]);
    expect(both.changes).toMatchObject([
      { about: "Planned 3h 30m, did 3h", words: "30m less" },
    ]);
  });

  it("splits time over midnight between the days", () => {
    const told = [
      {
        name: "late",
        on: "Study",
        plan: "22:00-23:00",
        did: "22:00-00:30",
        day: YESTERDAY,
      },
    ];
    expect(report(told)).toMatchObject({
      recorded: 30,
      unplanned: 0,
      rows: [{ words: "from another day" }],
      changes: [],
    });
    const both = report(told, { days: [YESTERDAY, DAY] });
    expect(both.days).toEqual([
      { day: YESTERDAY, planned: 60, recorded: 120 },
      { day: DAY, planned: 0, recorded: 30 },
    ]);
    expect(both.changes).toMatchObject([{ words: "1h 30m more" }]);
  });

  it("adds up what is not recorded, and where to start", () => {
    const told = [
      { name: "a", did: "09:00-10:00" },
      { name: "b", did: "11:00-19:55" },
      { name: "asks", plan: "10:00-10:30", day: YESTERDAY },
    ];
    const days = [YESTERDAY, DAY];
    expect(report(told, { days })).toMatchObject({ notRecorded: 90, fillIn: YESTERDAY });
    const blank = [
      {
        id: "x",
        day: DAY,
        from_minute: 600,
        to_minute: 660,
        updated_at: "1",
        deleted_at: null,
      },
    ];
    expect(report(told, { blank })).toMatchObject({ notRecorded: 0, fillIn: null });
  });

  it("lists the blocks that changed most", () => {
    const { changes } = report([
      { name: "same", plan: "08:00-09:00", did: "08:00-09:03" },
      { name: "over", plan: "09:00-10:00", did: "09:00-10:20" },
      { name: "skip", plan: "11:00-12:00", skipped: true },
      { name: "call", did: "13:00-13:30" },
      { name: "asks", plan: "14:00-18:00" },
      { name: "live", did: "15:00-now" },
    ]);
    expect(changes.map(({ block, about, words }) => [block.name, about, words])).toEqual([
      ["skip", "Planned 1h, skipped", "1h less"],
      ["call", "Not in your plan", "30m"],
      ["over", "Planned 1h, did 1h 20m", "20m more"],
    ]);
  });
});

describe("the sentence at the top", () => {
  const a = { name: "a", on: "Study", plan: "09:00-10:00" };
  const b = { name: "b", on: "Health", plan: "12:00-13:00" };
  const finding = (...told: Told[]) => report(told).finding;

  it("names what took more and what got less", () => {
    const more = { ...a, did: "09:00-10:20" };
    const less = { ...b, did: "12:00-12:30" };
    const both = report([more, less]);
    expect(both.finding).toBe(
      "Study took 20m more than you planned, and Health got 30m less",
    );
    expect(both.rows.every(({ isNamed }) => isNamed)).toBe(true);
    expect(finding(more)).toBe("Study took 20m more than you planned");
    expect(finding(less)).toBe("Health got 30m less than you planned");
  });

  it("needs a larger difference for a week", () => {
    const days = [YESTERDAY, DAY];
    expect(report([{ ...a, did: "09:00-10:20" }], { days }).finding).toBe(
      "You stayed close to your plan",
    );
  });

  it("does not call a day close to the plan when it was not", () => {
    expect(finding({ ...a, did: "09:00-10:05" })).toBe("You stayed close to your plan");
    expect(finding({ ...a, did: "09:00-10:00" }, { name: "c", did: "14:00-16:00" })).toBe(
      "You recorded 2h more than you planned",
    );
    expect(
      finding(
        { name: "c", plan: "11:00-12:00", skipped: true },
        { ...a, did: "09:00-10:00" },
        { name: "d", on: "Admin", did: "14:00-15:00" },
      ),
    ).toBe("You recorded about as much time as you planned");
  });

  it("works without a plan or without any time", () => {
    expect(finding({ name: "c", on: "Study", did: "14:00-16:00" })).toBe(
      "Most of your time went to Study",
    );
    expect(finding({ name: "c", did: "14:00-16:00" })).toBe(
      "Most of your time has no label",
    );
    expect(finding(a)).toBe("Nothing recorded yet");
    expect(finding()).toBe("Nothing recorded yet");
  });
});
