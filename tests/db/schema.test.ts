import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, runAs } from "./database";

const tables = [
  "profiles",
  "areas",
  "projects",
  "tasks",
  "blocks",
  "recordings",
  "blank_times",
] as const;

type Table = (typeof tables)[number];
type Row = Record<string, unknown>;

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

function insert(userId: string | null, table: Table, row: Row) {
  const columns = Object.keys(row);
  return runAs(
    db,
    userId,
    `insert into public.${table} (${columns.join(", ")})
     values (${columns.map((_, i) => `$${i + 1}`).join(", ")})`,
    Object.values(row),
  );
}

/** One valid row in every table, all belonging to the same person. */
function exampleRows(userId: string): Record<Table, Row> {
  const project = randomUUID();
  const task = randomUUID();
  const block = randomUUID();
  return {
    profiles: {
      user_id: userId,
      day_start: 480,
      day_end: 1320,
      time_zone: "Asia/Dhaka",
    },
    areas: { id: randomUUID(), user_id: userId, name: "Study", position: 0 },
    projects: { id: project, user_id: userId, name: "Thesis" },
    tasks: {
      id: task,
      user_id: userId,
      project_id: project,
      name: "Write introduction",
    },
    blocks: {
      id: block,
      user_id: userId,
      day: "2026-12-22",
      name: "Write introduction",
      project_id: project,
      task_id: task,
      plan_start: 540,
      plan_end: 630,
    },
    recordings: {
      id: randomUUID(),
      user_id: userId,
      block_id: block,
      started_at: "2026-12-22T03:05:00Z",
      ended_at: "2026-12-22T04:50:00Z",
      time_zone: "Asia/Dhaka",
    },
    blank_times: {
      id: randomUUID(),
      user_id: userId,
      day: "2026-12-22",
      from_minute: 700,
      to_minute: 720,
    },
  };
}

async function insertExample(userId: string) {
  const rows = exampleRows(userId);
  for (const table of tables) await insert(userId, table, rows[table]);
  return rows;
}

describe("each person reaches only their own rows", () => {
  it("covers every table in the database", async () => {
    const { rows } = await db.query(
      `select c.relname as name, c.relrowsecurity as protected
       from pg_class c
       where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')`,
    );
    expect(rows.map((row) => row.name).sort()).toEqual([...tables].sort());
    expect(rows.filter((row) => !row.protected)).toEqual([]);
  });

  it.each(tables)("%s: the owner can read and change it", async (table) => {
    await insertExample(ana);
    const read = await runAs(db, ana, `select user_id from public.${table}`);
    expect(read.rows).toEqual([{ user_id: ana }]);
    const change = await runAs(
      db,
      ana,
      `update public.${table} set user_id = user_id`,
    );
    expect(change.rowCount).toBe(1);
  });

  it.each(tables)("%s: another person sees nothing", async (table) => {
    await insertExample(ana);
    const read = await runAs(db, ben, `select * from public.${table}`);
    expect(read.rows).toEqual([]);
  });

  it.each(tables)("%s: another person changes nothing", async (table) => {
    await insertExample(ana);
    const change = await runAs(
      db,
      ben,
      `update public.${table} set created_at = now()`,
    );
    expect(change.rowCount).toBe(0);
  });

  it.each(tables)("%s: nobody can add a row for someone else", async (table) => {
    const rows = await insertExample(ana);
    const row = { ...rows[table] };
    if (table === "profiles") {
      await db.query("delete from public.profiles where user_id = $1", [ana]);
    } else {
      row.id = randomUUID();
    }
    await expect(insert(ben, table, row)).rejects.toThrow(/row-level security/);
  });

  it.each(tables)("%s: a row cannot be handed to someone else", async (table) => {
    await insertExample(ana);
    await expect(
      runAs(db, ana, `update public.${table} set user_id = $1`, [ben]),
    ).rejects.toThrow(/row-level security/);
  });

  it.each(tables)("%s: nobody can delete for real", async (table) => {
    await insertExample(ana);
    await expect(
      runAs(db, ana, `delete from public.${table}`),
    ).rejects.toThrow(/permission denied/);
  });

  it.each(tables)("%s: a visitor who is not signed in has no access", async (table) => {
    await expect(
      runAs(db, null, `select * from public.${table}`),
    ).rejects.toThrow(/permission denied/);
  });

  it("refuses rows that point at another person's rows", async () => {
    const anas = await insertExample(ana);
    const bens = exampleRows(ben);
    await expect(
      insert(ben, "tasks", { ...bens.tasks, project_id: anas.projects.id }),
    ).rejects.toThrow(/foreign key/);
    await expect(
      insert(ben, "recordings", { ...bens.recordings, block_id: anas.blocks.id }),
    ).rejects.toThrow(/foreign key/);
    await expect(
      insert(ben, "blocks", {
        ...bens.blocks,
        project_id: null,
        task_id: null,
        area_id: anas.areas.id,
      }),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("rules for the data", () => {
  it("keeps one running timer for each person", async () => {
    const { recordings } = await insertExample(ana);
    const running = { ...recordings, ended_at: null };
    await insert(ana, "recordings", { ...running, id: randomUUID() });
    await expect(
      insert(ana, "recordings", { ...running, id: randomUUID() }),
    ).rejects.toThrow(/one_running_timer_each/);
    const bens = await insertExample(ben);
    await insert(ben, "recordings", {
      ...bens.recordings,
      id: randomUUID(),
      ended_at: null,
    });
  });

  it("allows an area name again once the old area is archived", async () => {
    await insert(ana, "areas", { id: randomUUID(), name: "Health", position: 0 });
    const again = { id: randomUUID(), name: "health", position: 1 };
    await expect(insert(ana, "areas", again)).rejects.toThrow(/areas_one_name_each/);
    await runAs(db, ana, "update public.areas set archived_at = now()");
    await insert(ana, "areas", again);
  });

  it("refuses times that end before they start", async () => {
    const rows = await insertExample(ana);
    await expect(
      insert(ana, "blocks", { ...rows.blocks, id: randomUUID(), plan_end: 540 }),
    ).rejects.toThrow(/check constraint/);
    await expect(
      insert(ana, "recordings", {
        ...rows.recordings,
        id: randomUUID(),
        ended_at: "2026-12-22T03:00:00Z",
      }),
    ).rejects.toThrow(/check constraint/);
    await expect(
      runAs(db, ana, "update public.profiles set day_end = day_start"),
    ).rejects.toThrow(/check constraint/);
  });

  it("takes a plan that ends on the next day, up to 24 hours long", async () => {
    const { blocks } = await insertExample(ana);
    const planned = (plan_start: number, plan_end: number) =>
      insert(ana, "blocks", { ...blocks, id: randomUUID(), plan_start, plan_end });
    await planned(1290, 1500);
    await planned(1290, 2730);
    await expect(planned(1290, 2731)).rejects.toThrow(/plan_ends_after_it_starts/);
    await expect(planned(1440, 1500)).rejects.toThrow(/plan_ends_after_it_starts/);
  });

  it("refuses a plan with only a start", async () => {
    const { blocks } = await insertExample(ana);
    await expect(
      insert(ana, "blocks", { ...blocks, id: randomUUID(), plan_end: null }),
    ).rejects.toThrow(/check constraint/);
  });

  it("refuses a block in both a project and an area", async () => {
    const { areas } = await insertExample(ana);
    await expect(
      runAs(db, ana, "update public.blocks set area_id = $1", [areas.id]),
    ).rejects.toThrow(/check constraint/);
  });

  it("refuses a task from a different project", async () => {
    const { blocks } = await insertExample(ana);
    const other = randomUUID();
    await insert(ana, "projects", { id: other, name: "Portfolio" });
    await expect(
      insert(ana, "blocks", { ...blocks, id: randomUUID(), project_id: other }),
    ).rejects.toThrow(/foreign key/);
    await expect(
      insert(ana, "blocks", { ...blocks, id: randomUUID(), project_id: null }),
    ).rejects.toThrow(/check constraint/);
  });

  it("sets updated_at on every change, whatever the device sends", async () => {
    await insert(ana, "projects", { id: randomUUID(), name: "Thesis" });
    const first = await runAs(db, ana, "select updated_at from public.projects");
    await runAs(
      db,
      ana,
      "update public.projects set name = 'Book', updated_at = '2001-01-01'",
    );
    const second = await runAs(db, ana, "select updated_at from public.projects");
    expect(second.rows[0].updated_at.getTime()).toBeGreaterThanOrEqual(
      first.rows[0].updated_at.getTime(),
    );
  });

  it("only lets a planned block be skipped", async () => {
    await insertExample(ana);
    await runAs(db, ana, "update public.blocks set skipped = true");
    await expect(
      runAs(
        db,
        ana,
        "update public.blocks set plan_start = null, plan_end = null",
      ),
    ).rejects.toThrow(/only_a_plan_can_be_skipped/);
  });
});

describe("removing for good", () => {
  it("keeps a block and its recordings when its project is removed", async () => {
    await insertExample(ana);
    await db.query("delete from public.projects where user_id = $1", [ana]);
    const blocks = await runAs(
      db,
      ana,
      "select project_id, task_id from public.blocks",
    );
    expect(blocks.rows).toEqual([{ project_id: null, task_id: null }]);
    const recordings = await runAs(db, ana, "select id from public.recordings");
    expect(recordings.rowCount).toBe(1);
  });

  it("removes everything when the account is removed", async () => {
    await insertExample(ana);
    await insertExample(ben);
    await db.query("delete from auth.users where id = $1", [ana]);
    for (const table of tables) {
      const left = await db.query(
        `select user_id from public.${table} where user_id in ($1, $2)`,
        [ana, ben],
      );
      expect(left.rows, table).toEqual([{ user_id: ben }]);
    }
  });
});
