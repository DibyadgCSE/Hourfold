import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, runAs } from "./database";

let db: Client;
let drop: () => Promise<void>;
let ana: string;
let ben: string;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
});
afterAll(async () => {
  await drop?.();
});
beforeEach(async () => {
  ana = randomUUID();
  ben = randomUUID();
  await db.query("insert into auth.users (id) values ($1), ($2)", [ana, ben]);
});

type Row = Record<string, unknown> & { id: string; updated_at: string };
type Saved = { blocks: Row[]; recordings: Row[]; blank_times: Row[] };
type Changes = {
  blocks?: object[];
  recordings?: object[];
  blankTimes?: object[];
  stopAt?: string;
};

async function save(who: string | null, changes: Changes): Promise<Saved> {
  const { rows } = await runAs(db, who, "select public.save_day($1, $2, $3, $4) as saved", [
    JSON.stringify(changes.blocks ?? []),
    JSON.stringify(changes.recordings ?? []),
    JSON.stringify(changes.blankTimes ?? []),
    changes.stopAt ?? null,
  ]);
  return rows[0].saved;
}

const DAY = "2026-12-22";
const at = (time: string) => `${DAY}T${time}:00+00:00`;
const newBlock = (name = "Read") => ({
  id: randomUUID(),
  day: DAY,
  name,
  plan_start: 540,
  plan_end: 600,
});
const newRecording = (block: { id: string }, from: string, to: string | null = null) => ({
  id: randomUUID(),
  block_id: block.id,
  started_at: at(from),
  ended_at: to && at(to),
  time_zone: "UTC",
});

describe("save_day", () => {
  it("adds a block with its recording, and sending it twice changes nothing", async () => {
    const block = newBlock();
    const recording = newRecording(block, "09:00");
    const changes = { blocks: [block], recordings: [recording], stopAt: at("09:00") };
    await save(ana, changes);
    const saved = await save(ana, changes);
    expect(saved.blocks).toMatchObject([{ ...block, user_id: ana, skipped: false }]);
    expect(saved.recordings).toMatchObject([recording]);
    const { rows } = await db.query("select id from public.recordings where user_id = $1", [ana]);
    expect(rows).toHaveLength(1);
  });

  it("only touches the columns it is given", async () => {
    const block = newBlock();
    await save(ana, { blocks: [block] });
    await save(ana, { blocks: [{ id: block.id, name: "Read more" }] });
    const saved = await save(ana, { blocks: [{ id: block.id, plan_end: 660 }] });
    expect(saved.blocks).toMatchObject([{ name: "Read more", plan_start: 540, plan_end: 660 }]);
  });

  it("stops what is recording when something else starts", async () => {
    const [first, second] = [newBlock(), newBlock("Walk")];
    const one = newRecording(first, "09:00");
    const two = newRecording(second, "09:30");
    await save(ana, { blocks: [first], recordings: [one] });
    const saved = await save(ana, {
      blocks: [second],
      recordings: [two],
      stopAt: at("09:30"),
    });
    expect(saved.recordings.map(({ id, ended_at }) => [id, ended_at])).toEqual([
      [one.id, at("09:30")],
      [two.id, null],
    ]);
  });

  it("does not stop another person's timer", async () => {
    const block = newBlock();
    await save(ana, { blocks: [block], recordings: [newRecording(block, "09:00")] });
    expect((await save(ben, { stopAt: at("10:00") })).recordings).toEqual([]);
  });

  it("saves all of it or nothing", async () => {
    const block = newBlock();
    await expect(
      save(ana, { blocks: [block], recordings: [newRecording(block, "10:00", "09:00")] }),
    ).rejects.toThrow(/stops_after_it_starts/);
    const { rows } = await db.query("select id from public.blocks where id = $1", [block.id]);
    expect(rows).toEqual([]);
  });

  it("refuses a change that is based on an older version", async () => {
    const block = newBlock();
    const [first] = (await save(ana, { blocks: [block] })).blocks;
    const version = first!.updated_at;
    await save(ana, { blocks: [{ id: block.id, version, name: "Read more" }] });
    await expect(
      save(ana, { blocks: [{ id: block.id, version, name: "Read less" }] }),
    ).rejects.toMatchObject({ code: "HF001" });
  });

  it("refuses to change what was deleted, but can bring it back", async () => {
    const block = newBlock();
    await save(ana, { blocks: [block] });
    await save(ana, { blocks: [{ id: block.id, deleted_at: at("12:00") }] });
    await expect(
      save(ana, { blocks: [{ id: block.id, name: "Late" }] }),
    ).rejects.toMatchObject({ code: "HF002" });
    const saved = await save(ana, { blocks: [{ id: block.id, deleted_at: null }] });
    expect(saved.blocks).toMatchObject([{ name: "Read", deleted_at: null }]);
  });

  it("ignores a late Stop for a recording that has ended", async () => {
    const block = newBlock();
    const recording = newRecording(block, "09:00");
    await save(ana, { blocks: [block], recordings: [recording] });
    const stop = (time: string) =>
      save(ana, {
        recordings: [{ id: recording.id, only_running: true, ended_at: at(time) }],
      });
    expect((await stop("09:20")).recordings).toMatchObject([{ ended_at: at("09:20") }]);
    expect((await stop("09:50")).recordings).toEqual([]);
  });

  it("keeps blank times", async () => {
    const blank = { id: randomUUID(), day: DAY, from_minute: 600, to_minute: 630 };
    const saved = await save(ana, { blankTimes: [blank] });
    expect(saved.blank_times).toMatchObject([{ ...blank, user_id: ana }]);
  });

  it("cannot reach another person's rows", async () => {
    const block = newBlock();
    await save(ana, { blocks: [block] });
    await expect(save(ben, { blocks: [{ ...block, name: "Mine now" }] })).rejects.toThrow();
    await expect(
      save(ben, { recordings: [newRecording(block, "09:00")] }),
    ).rejects.toThrow(/foreign key/);
    const { rows } = await db.query("select name from public.blocks where id = $1", [block.id]);
    expect(rows).toEqual([{ name: "Read" }]);
  });

  it("ignores a user_id in a change", async () => {
    const saved = await save(ana, { blocks: [{ ...newBlock(), user_id: ben }] });
    expect(saved.blocks).toMatchObject([{ user_id: ana }]);
  });

  it("is closed to people who are not signed in", async () => {
    await expect(save(null, {})).rejects.toThrow(/permission denied/);
    await expect(runAs(db, null, "select public.server_time()")).rejects.toThrow(
      /permission denied/,
    );
  });
});
