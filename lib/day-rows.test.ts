import { describe, expect, it } from "vitest";
import {
  mergeRows,
  noRows,
  runningIn,
  undoOf,
  withChanges,
  type BlockRow,
  type ProjectRow,
  type RecordingRow,
  type TaskRow,
} from "./day-rows";

const block = (id: string, more: Partial<BlockRow> = {}): BlockRow => ({
  id,
  day: "2026-12-22",
  name: id,
  project_id: null,
  area_id: null,
  task_id: null,
  plan_start: 540,
  plan_end: 600,
  skipped: false,
  updated_at: "2026-12-22T09:00:00.1+00:00",
  deleted_at: null,
  ...more,
});
const recording = (id: string, more: Partial<RecordingRow> = {}): RecordingRow => ({
  id,
  block_id: "read",
  started_at: "2026-12-22T09:00:00+00:00",
  ended_at: null,
  time_zone: "UTC",
  updated_at: "2026-12-22T09:00:00.1+00:00",
  deleted_at: null,
  ...more,
});
const saved = {
  created_at: "2026-12-22T08:00:00.1+00:00",
  updated_at: "2026-12-22T09:00:00.1+00:00",
  deleted_at: null,
};
const thesis: ProjectRow = {
  ...saved,
  id: "thesis",
  name: "Thesis",
  deadline: null,
  finished_at: null,
};
const outline: TaskRow = {
  ...saved,
  id: "outline",
  project_id: "thesis",
  name: "Outline",
  due_on: null,
  done_at: null,
};
const NOW = "2026-12-22T10:00:00Z";
const rows = mergeRows(noRows, {
  blocks: [block("read"), block("walk")],
  recordings: [recording("one")],
});
const nothing = { projects: [], tasks: [], blocks: [], recordings: [], blank_times: [] };

describe("mergeRows", () => {
  it("keeps the newest version of a row, whatever the order", () => {
    const newer = block("read", {
      name: "Read more",
      updated_at: "2026-12-22T09:00:00.15+00:00",
    });
    expect(mergeRows(rows, { blocks: [newer] }).blocks.read).toBe(newer);
    const merged = mergeRows(mergeRows(noRows, { blocks: [newer] }), {
      blocks: [block("read")],
    });
    expect(merged.blocks.read).toBe(newer);
  });
});

describe("withChanges", () => {
  it("shows a new timer and stops the old one", () => {
    const next = withChanges(rows, {
      blocks: [{ id: "walk", skipped: false }],
      recordings: [{ id: "two", block_id: "walk", started_at: NOW, ended_at: null }],
      stopRunningAt: NOW,
    });
    expect(next.recordings.one?.ended_at).toBe(NOW);
    expect(runningIn(next)?.id).toBe("two");
    expect(runningIn(rows)?.id).toBe("one");
  });

  it("has no running timer when its block is deleted", () => {
    const next = withChanges(rows, { blocks: [{ id: "read", deleted_at: NOW }] });
    expect(runningIn(next)).toBeUndefined();
  });
});

describe("undoOf", () => {
  it("resumes the old timer after removing the new one", () => {
    const changes = {
      recordings: [{ id: "two", block_id: "walk", started_at: NOW, ended_at: null }],
      stopRunningAt: NOW,
    };
    const saved = {
      ...nothing,
      recordings: [
        recording("one", { ended_at: NOW, updated_at: "v1" }),
        recording("two", { block_id: "walk", updated_at: "v2" }),
      ],
    };
    expect(undoOf(rows, changes, saved, NOW).recordings).toEqual([
      { id: "two", version: "v2", deleted_at: NOW },
      { id: "one", version: "v1", ended_at: null },
    ]);
  });

  it("only puts back the columns that were changed", () => {
    const saved = {
      ...nothing,
      blocks: [block("read", { name: "Read more", plan_end: 700, updated_at: "v1" })],
    };
    const undo = undoOf(rows, { blocks: [{ id: "read", name: "Read more" }] }, saved, NOW);
    expect(undo.blocks).toEqual([{ id: "read", version: "v1", name: "read" }]);
  });

  it("brings back what was deleted", () => {
    const saved = {
      ...nothing,
      blocks: [block("read", { deleted_at: NOW, updated_at: "v1" })],
    };
    const undo = undoOf(rows, { blocks: [{ id: "read", deleted_at: NOW }] }, saved, NOW);
    expect(undo.blocks).toEqual([{ id: "read", version: "v1", deleted_at: null }]);
  });
});

describe("deleting a project or a task", () => {
  const work = block("work", { project_id: "thesis", task_id: "outline" });
  const before = mergeRows(noRows, {
    projects: [thesis],
    tasks: [outline],
    blocks: [work, block("walk")],
  });

  it("shows the tasks gone and the blocks without a label", () => {
    const next = withChanges(before, { projects: [{ id: "thesis", deleted_at: NOW }] });
    expect(next.tasks.outline!.deleted_at).toBe(NOW);
    expect(next.blocks.work).toEqual({ ...work, project_id: null, task_id: null });
    expect(next.blocks.walk).toBe(before.blocks.walk);
  });

  it("keeps the project of a block when only the task goes", () => {
    const next = withChanges(before, { tasks: [{ id: "outline", deleted_at: NOW }] });
    expect(next.blocks.work).toEqual({ ...work, task_id: null });
  });

  it("can put everything back", () => {
    const answer = {
      ...nothing,
      projects: [{ ...thesis, deleted_at: NOW, updated_at: "v1" }],
      tasks: [{ ...outline, deleted_at: NOW, updated_at: "v2" }],
      blocks: [
        { ...work, project_id: null, task_id: null, updated_at: "v3" },
        // Added on another device, and never seen here.
        block("new", { updated_at: "v4" }),
      ],
    };
    const changes = { projects: [{ id: "thesis", deleted_at: NOW }] };
    expect(undoOf(before, changes, answer, NOW)).toMatchObject({
      projects: [{ id: "thesis", version: "v1", deleted_at: null }],
      tasks: [{ id: "outline", version: "v2", deleted_at: null }],
      blocks: [{ id: "work", version: "v3", project_id: "thesis", task_id: "outline" }],
    });
  });

  it("removes a new project in one step, together with its new tasks", () => {
    const answer = { ...nothing, projects: [thesis], tasks: [outline] };
    const changes = {
      projects: [{ id: "thesis", name: "Thesis" }],
      tasks: [{ id: "outline", project_id: "thesis", name: "Outline" }],
    };
    const undo = undoOf(noRows, changes, answer, NOW);
    expect(undo.projects).toEqual([
      { id: "thesis", version: thesis.updated_at, deleted_at: NOW },
    ]);
    expect(undo.tasks).toEqual([]);
  });
});
