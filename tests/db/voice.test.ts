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

const use = async (who: string | null) =>
  (await runAs(db, who, "select public.count_voice_use() as counted")).rows[0].counted;

describe("count_voice_use", () => {
  it("allows 30 a day, for each person apart", async () => {
    for (let i = 0; i < 30; i += 1) expect(await use(ana)).toBe(true);
    expect(await use(ana)).toBe(false);
    expect(await use(ana)).toBe(false);
    expect(await use(ben)).toBe(true);
  });

  it("starts again the next day, and forgets the day before", async () => {
    await db.query(
      "insert into upkeep.voice_uses values ($1, (now() at time zone 'utc')::date - 1, 30)",
      [ana],
    );
    expect(await use(ana)).toBe(true);
    const { rows } = await db.query(
      "select count from upkeep.voice_uses where user_id = $1",
      [ana],
    );
    expect(rows).toEqual([{ count: 1 }]);
  });

  it("is closed to visitors, and nobody can reach the numbers", async () => {
    await expect(use(null)).rejects.toThrow(/permission denied/);
    await expect(runAs(db, ana, "select * from upkeep.voice_uses")).rejects.toThrow(
      /permission denied/,
    );
    await expect(runAs(db, ana, "delete from upkeep.voice_uses")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("goes with the account", async () => {
    await use(ana);
    await runAs(db, ana, "select public.delete_my_account()");
    const { rowCount } = await db.query(
      "select from upkeep.voice_uses where user_id = $1",
      [ana],
    );
    expect(rowCount).toBe(0);
  });
});
