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

const finishSetup = (userId: string | null, areas: string[], start = 480) =>
  runAs(db, userId, "select public.finish_setup($1, 1320::smallint, 'Asia/Dhaka', $2)", [
    start,
    areas,
  ]);

const areaNames = async (userId: string) =>
  (
    await runAs(db, userId, "select name from public.areas order by position")
  ).rows.map((row) => row.name);

describe("finish_setup", () => {
  it("saves the day and the areas in the order they were given", async () => {
    await finishSetup(ana, ["Study", " Health "]);
    const profile = await runAs(
      db,
      ana,
      "select user_id, day_start, day_end, time_zone from public.profiles",
    );
    expect(profile.rows).toEqual([
      { user_id: ana, day_start: 480, day_end: 1320, time_zone: "Asia/Dhaka" },
    ]);
    expect(await areaNames(ana)).toEqual(["Study", "Health"]);
  });

  it("works without any areas", async () => {
    await finishSetup(ana, []);
    expect(await areaNames(ana)).toEqual([]);
  });

  it("keeps the first answers when it is sent twice", async () => {
    await finishSetup(ana, ["Study"]);
    await finishSetup(ana, ["Family"], 600);
    const profile = await runAs(db, ana, "select day_start from public.profiles");
    expect(profile.rows).toEqual([{ day_start: 480 }]);
    expect(await areaNames(ana)).toEqual(["Study"]);
  });

  it("saves nothing at all when one part is wrong", async () => {
    await expect(finishSetup(ana, ["Study", " "])).rejects.toThrow(/check constraint/);
    const profile = await runAs(db, ana, "select 1 from public.profiles");
    expect(profile.rowCount).toBe(0);
  });

  it("is closed to visitors", async () => {
    await expect(finishSetup(null, [])).rejects.toThrow(/permission denied/);
  });
});

describe("delete_my_account", () => {
  it("removes the caller and everything they saved, and nobody else", async () => {
    await finishSetup(ana, ["Study"]);
    await finishSetup(ben, ["Health"]);
    await runAs(db, ana, "select public.delete_my_account()");
    const { rows } = await db.query(
      `select id, (select count(*)::int from public.areas where user_id = users.id) as areas
       from auth.users where id in ($1, $2)`,
      [ana, ben],
    );
    expect(rows).toEqual([{ id: ben, areas: 1 }]);
    expect((await runAs(db, ana, "select 1 from public.profiles")).rowCount).toBe(0);
  });

  it("is closed to visitors", async () => {
    await expect(
      runAs(db, null, "select public.delete_my_account()"),
    ).rejects.toThrow(/permission denied/);
  });
});
