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
type Saved = Record<"projects" | "tasks" | "blocks" | "recordings", Row[]>;

async function save(
  who: string,
  changes: { projects?: object[]; tasks?: object[]; blocks?: object[] },
): Promise<Saved> {
  const { rows } = await runAs(
    db,
    who,
    `select public.save_day(
       changed_blocks => $1, changed_projects => $2, changed_tasks => $3) as saved`,
    [changes.blocks, changes.projects, changes.tasks].map((list) =>
      JSON.stringify(list ?? []),
    ),
  );
  return rows[0].saved;
}

const NOW = "2026-12-22T10:00:00+00:00";

async function thesis() {
  const project = { id: randomUUID(), name: "Thesis", deadline: "2027-01-29" };
  const tasks = ["Outline", "Read", "Write"].map((name) => ({
    id: randomUUID(),
    project_id: project.id,
    name,
  }));
  const block = {
    id: randomUUID(),
    day: "2026-12-22",
    name: "Outline",
    project_id: project.id,
    task_id: tasks[0]!.id,
    plan_start: 540,
    plan_end: 600,
  };
  const saved = await save(ana, { projects: [project], tasks, blocks: [block] });
  return { project, tasks, block, saved };
}

describe("projects and tasks in save_day", () => {
  it("adds a project with its tasks and a block in one go", async () => {
    const { project, tasks, block, saved } = await thesis();
    expect(saved.projects).toMatchObject([{ ...project, finished_at: null, user_id: ana }]);
    expect(saved.tasks).toMatchObject(tasks);
    expect(saved.blocks).toMatchObject([block]);
  });

  it("keeps the order of tasks that were added together", async () => {
    const { tasks } = await thesis();
    const { rows } = await runAs(
      db,
      ana,
      "select name from public.tasks order by created_at",
    );
    expect(rows).toEqual(tasks.map(({ name }) => ({ name })));
  });

  it("changes only the columns that are sent", async () => {
    const { project, tasks } = await thesis();
    const saved = await save(ana, {
      projects: [{ id: project.id, name: "My thesis" }],
      tasks: [{ id: tasks[0]!.id, done_at: NOW }],
    });
    expect(saved.projects).toMatchObject([{ name: "My thesis", deadline: "2027-01-29" }]);
    expect(saved.tasks).toMatchObject([{ name: "Outline", done_at: NOW }]);
  });

  it("deletes a project with its tasks, and keeps the blocks", async () => {
    const { project, block } = await thesis();
    const gone = await save(ana, { projects: [{ id: project.id, deleted_at: NOW }] });
    expect(gone.tasks).toHaveLength(3);
    expect(gone.tasks.every(({ deleted_at }) => deleted_at === NOW)).toBe(true);
    expect(gone.blocks).toMatchObject([
      { id: block.id, project_id: null, task_id: null, deleted_at: null },
    ]);

    // Undo sends every row back, each with the version from the answer.
    const back = await save(ana, {
      projects: gone.projects.map(({ id, updated_at }) => ({
        id,
        version: updated_at,
        deleted_at: null,
      })),
      tasks: gone.tasks.map(({ id, updated_at }) => ({
        id,
        version: updated_at,
        deleted_at: null,
      })),
      blocks: gone.blocks.map(({ id, updated_at }) => ({
        id,
        version: updated_at,
        project_id: block.project_id,
        task_id: block.task_id,
      })),
    });
    expect(back.blocks).toMatchObject([block]);
    expect(back.tasks.every(({ deleted_at }) => deleted_at === null)).toBe(true);
  });

  it("deletes a task, and keeps the block on its project", async () => {
    const { project, tasks, block } = await thesis();
    const gone = await save(ana, { tasks: [{ id: tasks[0]!.id, deleted_at: NOW }] });
    expect(gone.blocks).toMatchObject([
      { id: block.id, project_id: project.id, task_id: null },
    ]);
  });

  it("refuses changes to something that was changed or deleted since", async () => {
    const { project, tasks, saved } = await thesis();
    const version = saved.projects[0]!.updated_at;
    await save(ana, { projects: [{ id: project.id, name: "Newer" }] });
    await expect(
      save(ana, { projects: [{ id: project.id, version, name: "Older" }] }),
    ).rejects.toMatchObject({ code: "HF001" });

    await save(ana, { projects: [{ id: project.id, deleted_at: NOW }] });
    for (const changes of [
      { projects: [{ id: project.id, name: "Again" }] },
      { tasks: [{ id: tasks[0]!.id, name: "Again" }] },
      { tasks: [{ id: randomUUID(), project_id: project.id, name: "New" }] },
    ]) {
      await expect(save(ana, changes)).rejects.toMatchObject({ code: "HF002" });
    }
  });

  it("keeps people out of each other's projects", async () => {
    const { project, tasks } = await thesis();
    await expect(
      save(ben, { projects: [{ id: project.id, name: "Mine now", deleted_at: NOW }] }),
    ).rejects.toThrow();
    await expect(
      save(ben, { tasks: [{ id: tasks[0]!.id, project_id: project.id, name: "Mine now" }] }),
    ).rejects.toThrow();
    await expect(
      save(ben, { tasks: [{ id: randomUUID(), project_id: project.id, name: "Sneaky" }] }),
    ).rejects.toThrow();
    const { rows } = await db.query(
      "select name, deleted_at from public.projects where id = $1",
      [project.id],
    );
    expect(rows).toEqual([{ name: "Thesis", deleted_at: null }]);
  });
});
