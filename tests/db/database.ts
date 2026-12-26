import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const adminUrl =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5432/postgres";

const migrationsFolder = join(process.cwd(), "supabase/migrations");

/** Any number will do, as long as every test file uses the same one. */
const ROLES_LOCK = 20261226;

/** Creates an empty database, applies every migration, and connects to it. */
export async function createTestDatabase() {
  const name = `hourfold_test_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const db = new Client({ connectionString: url.toString() });
  await db.connect();

  const drop = async () => {
    await db.end();
    await admin.query(`drop database ${name}`);
    await admin.end();
  };

  try {
    // Roles belong to the whole server, so test files that start together would
    // create the same ones. They take turns on the connection they all share.
    await admin.query("select pg_advisory_lock($1)", [ROLES_LOCK]);
    try {
      await db.query(
        readFileSync(join(process.cwd(), "tests/db/supabase-shim.sql"), "utf8"),
      );
    } finally {
      await admin.query("select pg_advisory_unlock($1)", [ROLES_LOCK]);
    }
    for (const file of readdirSync(migrationsFolder).sort()) {
      if (file.endsWith(".sql")) {
        await db.query(readFileSync(join(migrationsFolder, file), "utf8"));
      }
    }
  } catch (error) {
    await drop();
    throw error;
  }

  return { db, drop };
}

/** Runs one statement the way the browser would, signed in as this person. */
export async function runAs(
  db: Client,
  userId: string | null,
  sql: string,
  values: unknown[] = [],
) {
  await db.query("begin");
  try {
    await db.query(`set local role ${userId ? "authenticated" : "anon"}`);
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      userId ? JSON.stringify({ sub: userId }) : "",
    ]);
    const result = await db.query(sql, values);
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}
