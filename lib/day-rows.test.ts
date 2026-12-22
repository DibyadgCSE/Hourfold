import { describe, expect, it } from "vitest";
import {
  mergeRows,
  noRows,
  runningIn,
  undoOf,
  withChanges,
  type BlockRow,
  type RecordingRow,
} from "./day-rows";

const block = (id: string, more: Partial<BlockRow> = {}): BlockRow => ({
  id,
  day: "2026-12-22",
  name: id,
  area_id: null,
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
const NOW = "2026-12-22T10:00:00Z";
const rows = mergeRows(noRows, {
  blocks: [block("read"), block("walk")],
  recordings: [recording("one")],
});
const nothing = { blocks: [], recordings: [], blank_times: [] };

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
