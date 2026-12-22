import { describe, expect, it } from "vitest";
import {
  mergeRows,
  noRows,
  type BlockRow,
  type ProjectRow,
  type RecordingRow,
  type TaskRow,
} from "./day-rows";
import { daysLeft, projectsFrom, tasksToPlan } from "./projects";

// A Tuesday.
const TODAY = "2026-12-22";
const at = (time: string, day = TODAY) => `${day}T${time}:00Z`;
const now = { moment: Date.parse(at("14:20")), today: TODAY, minute: 860 };
const saved = { created_at: "1", updated_at: "1", deleted_at: null };

const project = (id: string, more: Partial<ProjectRow> = {}): ProjectRow => ({
  ...saved,
  id,
  name: id,
  deadline: null,
  finished_at: null,
  ...more,
});
const task = (id: string, more: Partial<TaskRow> = {}): TaskRow => ({
  ...saved,
  id,
  project_id: "thesis",
  name: id,
  due_on: null,
  done_at: null,
  ...more,
});
const block = (id: string, more: Partial<BlockRow> = {}): BlockRow => ({
  ...saved,
  id,
  day: TODAY,
  name: id,
  project_id: "thesis",
  area_id: null,
  task_id: null,
  plan_start: null,
  plan_end: null,
  skipped: false,
  ...more,
});
const recording = (
  block_id: string,
  from: string,
  to: string | null,
  time_zone = "UTC",
): RecordingRow => ({
  ...saved,
  id: `${block_id} ${from}`,
  block_id,
  started_at: from,
  ended_at: to,
  time_zone,
});

describe("projectsFrom", () => {
  const rows = mergeRows(noRows, {
    projects: [project("thesis"), project("site", { created_at: "2" })],
    tasks: [
      task("second", { created_at: "2" }),
      task("first"),
      task("ready", { done_at: at("10:00") }),
      task("gone", { deleted_at: at("10:00") }),
    ],
    blocks: [
      block("old", { day: "2026-12-10", task_id: "first" }),
      block("late", { day: "2026-12-20" }),
      block("now", { task_id: "second" }),
      block("missed", { plan_start: 540, plan_end: 600 }),
      block("evening", { plan_start: 1140, plan_end: 1200, task_id: "first" }),
      block("tomorrow", { day: "2026-12-23", plan_start: 480, plan_end: 540 }),
      block("other", { project_id: null }),
      block("deleted", { deleted_at: at("10:00") }),
    ],
    recordings: [
      recording("old", at("09:00", "2026-12-10"), at("11:00", "2026-12-10")),
      // Over midnight from Sunday to Monday.
      recording("late", at("23:00", "2026-12-20"), at("00:30", "2026-12-21")),
      recording("now", at("14:00"), null),
      recording("other", at("09:00"), at("10:00")),
      recording("deleted", at("09:00"), at("10:00")),
    ],
  });
  const [thesis, site] = projectsFrom(rows, now, 1);

  it("adds up all the time and what fell in this week", () => {
    expect(thesis!.minutes).toBe(120 + 90 + 20);
    expect(thesis!.weekMinutes).toBe(30 + 20);
    expect(thesis!.week.map(({ minutes }) => minutes)).toEqual([30, 20, 0, 0, 0, 0, 0]);
    expect(site).toMatchObject({ minutes: 0, weekMinutes: 0, sessions: [], next: null });
  });

  it("starts the week on the day the person chose", () => {
    const [thesis] = projectsFrom(rows, now, 0);
    expect(thesis!.week[0]).toEqual({ day: "2026-12-20", minutes: 60 });
    expect(thesis!.weekMinutes).toBe(110);
  });

  it("counts a day in the time zone of the recording", () => {
    const abroad = mergeRows(noRows, {
      projects: [project("thesis")],
      blocks: [block("flight")],
      recordings: [
        // Monday morning in Auckland, still Sunday in UTC.
        recording(
          "flight",
          at("20:00", "2026-12-20"),
          at("21:00", "2026-12-20"),
          "Pacific/Auckland",
        ),
      ],
    });
    expect(projectsFrom(abroad, now, 1)[0]!.week[0]!.minutes).toBe(60);
  });

  it("tells what is recording and what comes next", () => {
    expect(thesis!.running).toBe("now");
    expect(thesis!.next).toEqual({ name: "evening", day: TODAY, start: 1140 });
    expect(thesis!.sessions.map(({ block }) => block.name)).toEqual(["now", "late", "old"]);
  });

  it("puts tasks in the order they were added, with their time and plan", () => {
    expect(thesis!.open).toMatchObject([
      { task: { id: "first" }, minutes: 120, isRunning: false, planned: { start: 1140 } },
      { task: { id: "second" }, minutes: 20, isRunning: true, planned: null },
    ]);
    expect(thesis!.done.map(({ task }) => task.id)).toEqual(["ready"]);
  });
});

describe("tasksToPlan", () => {
  it("leaves out what is done, planned, recording or finished", () => {
    const rows = mergeRows(noRows, {
      projects: [
        project("thesis"),
        project("over", { finished_at: at("09:00") }),
        project("gone", { deleted_at: at("09:00") }),
      ],
      tasks: [
        task("someday"),
        task("later", { due_on: "2026-12-30" }),
        task("soon", { due_on: "2026-12-24" }),
        task("missed"),
        task("done", { done_at: at("09:00") }),
        task("planned"),
        task("recording"),
        task("in finished", { project_id: "over" }),
        task("in deleted", { project_id: "gone" }),
      ],
      blocks: [
        block("a", { task_id: "missed", plan_start: 540, plan_end: 600 }),
        block("b", { task_id: "planned", plan_start: 900, plan_end: 960 }),
        block("c", { task_id: "recording", plan_start: 840, plan_end: 960 }),
      ],
      recordings: [recording("c", at("14:00"), null)],
    });
    expect(tasksToPlan(rows, now).map(({ task }) => task.id)).toEqual([
      "soon",
      "later",
      "missed",
      "someday",
    ]);
  });
});

describe("daysLeft", () => {
  it("says how far away a deadline is", () => {
    expect(daysLeft("2027-01-29", TODAY)).toEqual({ isLate: false, words: "38 days left" });
    expect(daysLeft("2026-12-23", TODAY).words).toBe("1 day left");
    expect(daysLeft(TODAY, TODAY)).toEqual({ isLate: false, words: "Today" });
    expect(daysLeft("2026-12-20", TODAY)).toEqual({ isLate: true, words: "2 days late" });
  });
});
