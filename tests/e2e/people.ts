import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

// Ask the local copy of Supabase for its own addresses and keys.
const local = JSON.parse(
  execFileSync("npx", ["supabase", "status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }),
) as { API_URL: string; MAILPIT_URL: string; SECRET_KEY: string };

const admin = createClient(local.API_URL, local.SECRET_KEY, {
  auth: { persistSession: false },
});

export const PASSWORD = "correct horse 7";

export const newEmail = () => `person-${randomUUID()}@example.com`;

/** A person who has confirmed their email, and finished setup unless told not to. */
export async function createPerson({ setUp = true } = {}) {
  const email = newEmail();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  if (setUp) {
    await admin
      .from("profiles")
      .insert({ user_id: id, time_zone: "Asia/Dhaka" })
      .throwOnError();
    await admin
      .from("areas")
      .insert([
        { user_id: id, name: "Study", position: 0 },
        { user_id: id, name: "Health", position: 1 },
      ])
      .throwOnError();
  }
  return { id, email };
}

export async function savedFor(id: string) {
  const [profile, areas] = await Promise.all([
    admin.from("profiles").select().eq("user_id", id).maybeSingle().throwOnError(),
    admin
      .from("areas")
      .select()
      .eq("user_id", id)
      .is("archived_at", null)
      .order("position")
      .throwOnError(),
  ]);
  return { profile: profile.data, areas: areas.data!.map((area) => area.name) };
}

type NewProject = {
  name: string;
  deadline?: string;
  finished?: boolean;
  tasks?: { name: string; due?: string; done?: boolean }[];
};

/** Adds projects with their tasks. Resolves to the ids of the projects. */
export async function addProjects(userId: string, projects: NewProject[]) {
  const done = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const createdAt = (i: number) => new Date(Date.parse(done) + i * 1000).toISOString();
  const rows = projects.map(({ name, deadline = null, finished }, i) => ({
    id: randomUUID(),
    user_id: userId,
    name,
    deadline,
    finished_at: finished ? done : null,
    created_at: createdAt(i),
  }));
  await admin.from("projects").insert(rows).throwOnError();
  await admin
    .from("tasks")
    .insert(
      projects.flatMap(({ tasks = [] }, i) =>
        tasks.map((task, j) => ({
          user_id: userId,
          project_id: rows[i]!.id,
          name: task.name,
          due_on: task.due ?? null,
          done_at: task.done ? done : null,
          created_at: createdAt(j),
        })),
      ),
    )
    .throwOnError();
  return rows.map(({ id }) => id);
}

/** Projects that are not deleted, each with the names of its open and done tasks. */
export async function savedProjects(userId: string) {
  const { data } = await admin
    .from("projects")
    .select("name, deadline, finished_at, tasks(name, due_on, done_at, deleted_at)")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .order("created_at")
    .order("created_at", { referencedTable: "tasks" })
    .throwOnError();
  return data.map(({ name, deadline, finished_at, tasks }) => {
    const here = tasks.filter(({ deleted_at }) => !deleted_at);
    return {
      name,
      deadline,
      finished: finished_at !== null,
      open: here.filter(({ done_at }) => !done_at).map(({ name }) => name),
      done: here.filter(({ done_at }) => done_at).map(({ name }) => name),
    };
  });
}

type PlannedBlock = {
  day: string;
  name: string;
  plan_start?: number;
  plan_end?: number;
  area?: string;
  project?: string;
  /** Needs its project too. */
  task?: string;
  /** Recorded times, such as ["2026-12-22T09:00:00+06:00", null]. */
  recorded?: [string, string | null][];
};

export async function planBlocks(userId: string, blocks: PlannedBlock[]) {
  const { data: areas } = await admin
    .from("areas")
    .select("id, name")
    .eq("user_id", userId)
    .throwOnError();
  const { data: tasks } = await admin
    .from("tasks")
    .select("id, name")
    .eq("user_id", userId)
    .throwOnError();
  const { data: projects } = await admin
    .from("projects")
    .select("id, name")
    .eq("user_id", userId)
    .throwOnError();
  const idOf = (list: { id: string; name: string }[], wanted?: string) =>
    list.find(({ name }) => name === wanted)?.id ?? null;
  const rows = blocks.map(({ area, project, task, day, name, plan_start, plan_end }) => ({
    id: randomUUID(),
    user_id: userId,
    day,
    name,
    plan_start,
    plan_end,
    area_id: idOf(areas, area),
    project_id: idOf(projects, project),
    task_id: idOf(tasks, task),
  }));
  await admin.from("blocks").insert(rows).throwOnError();
  await admin
    .from("recordings")
    .insert(
      blocks.flatMap(({ recorded = [] }, i) =>
        recorded.map(([started_at, ended_at]) => ({
          user_id: userId,
          block_id: rows[i]!.id,
          started_at,
          ended_at,
          time_zone: "Asia/Dhaka",
        })),
      ),
    )
    .throwOnError();
}

/** The recordings that are not deleted, as "Read 09:00:00-10:00:00" in Dhaka. */
export async function savedRecordings(userId: string) {
  const { data } = await admin
    .from("recordings")
    .select("started_at, ended_at, blocks!inner(name)")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .order("started_at")
    .overrideTypes<
      { started_at: string; ended_at: string | null; blocks: { name: string } }[],
      { merge: false }
    >()
    .throwOnError();
  const clock = (moment: string | null) =>
    moment
      ? new Date(moment).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka" })
      : "now";
  return data.map(
    ({ started_at, ended_at, blocks }) =>
      `${blocks.name} ${clock(started_at)}-${clock(ended_at)}`,
  );
}

/** The blocks that are not deleted, in time order. */
export async function savedBlocks(userId: string) {
  const { data } = await admin
    .from("blocks")
    .select("day, name, plan_start, plan_end, areas(name)")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .order("day")
    .order("plan_start")
    .overrideTypes<(PlannedBlock & { areas: { name: string } | null })[], { merge: false }>()
    .throwOnError();
  return data.map(({ areas, ...block }) => ({ ...block, area: areas?.name ?? null }));
}

export async function accountExists(id: string) {
  const { data } = await admin.auth.admin.getUserById(id);
  return data.user !== null;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The link in the newest email to this address, which has to show the logo too. */
export async function linkFor(email: string, subject: RegExp) {
  let link = "";
  let logo = "";
  await expect(async () => {
    const found = await fetch(
      `${local.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    ).then((response) => response.json());
    const mail = found.messages.find((message: { Subject: string }) =>
      subject.test(message.Subject),
    );
    expect(mail).toBeTruthy();
    const { HTML } = await fetch(`${local.MAILPIT_URL}/api/v1/message/${mail.ID}`).then(
      (response) => response.json(),
    );
    link = /href="([^"]+)"/.exec(HTML)![1].replaceAll("&amp;", "&");
    logo = /<img src="([^"]+)"/.exec(HTML)![1];
  }).toPass({ timeout: 10_000 });
  expect(logo).toMatch(/^https:.+\/storage\/v1\/object\/public\/brand\/email-mark\.png$/);
  return link;
}
