import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDatabase, runAs } from "./database";

let db: Client;
let drop: () => Promise<void>;
const ana = randomUUID();

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  await db.query("insert into auth.users (id) values ($1)", [ana]);
});
afterAll(async () => {
  await drop?.();
});

/** Adds a row of Ana's, deleted so many days ago or not at all. */
async function add(table: string, columns: Record<string, unknown>, daysAgo?: number) {
  const names = ["user_id", ...Object.keys(columns)];
  const { rows } = await db.query(
    `insert into public.${table} (${names.join(", ")}, deleted_at)
     values (${names.map((_, i) => `$${i + 1}`).join(", ")},
             now() - $${names.length + 1}::int * interval '1 day')
     returning id`,
    [ana, ...Object.values(columns), daysAgo ?? null],
  );
  return rows[0].id as string;
}

const all = async (table: string) =>
  (await db.query(`select * from public.${table}`)).rows;

it("removes only what was deleted more than 30 days ago", async () => {
  const kept = await add("projects", { name: "Kept" });
  await add("projects", { name: "Lately" }, 29);
  await add("projects", { name: "Long ago" }, 31);
  const task = await add("tasks", { name: "Long ago", project_id: kept }, 31);
  const block = await add("blocks", {
    name: "Kept",
    day: "2026-12-22",
    project_id: kept,
    task_id: task,
  });
  const time = {
    block_id: block,
    started_at: "2026-12-22T09:00Z",
    ended_at: "2026-12-22T10:00Z",
    time_zone: "UTC",
  };
  await add("recordings", time);
  await add("recordings", time, 31);
  await add("areas", { name: "Long ago" }, 31);
  await add("blank_times", { day: "2026-12-22", from_minute: 0, to_minute: 60 }, 31);

  await db.query("select upkeep.remove_deleted_rows()");

  const names = (await all("projects")).map(({ name }) => name).sort();
  expect(names).toEqual(["Kept", "Lately"]);
  expect(await all("blocks")).toMatchObject([{ project_id: kept, task_id: null }]);
  expect(await all("recordings")).toMatchObject([{ deleted_at: null }]);
  for (const table of ["tasks", "areas", "blank_times"]) {
    expect(await all(table), table).toEqual([]);
  }
});

it("cannot be run by someone who is signed in", async () => {
  await expect(runAs(db, ana, "select upkeep.remove_deleted_rows()")).rejects.toThrow(
    /permission denied/,
  );
});
