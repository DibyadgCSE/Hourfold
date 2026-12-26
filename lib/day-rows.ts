import type { Day } from "./dates";

/** Rows as the database keeps them. */
export type ProjectRow = {
  id: string;
  name: string;
  deadline: Day | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type TaskRow = {
  id: string;
  project_id: string;
  name: string;
  due_on: Day | null;
  done_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type BlockRow = {
  id: string;
  day: Day;
  name: string;
  /** A project or an area, never both. */
  project_id: string | null;
  area_id: string | null;
  /** Only together with its project. */
  task_id: string | null;
  /**
   * Minutes after midnight, both or neither. A plan can end on the next day:
   * then plan_end is past 1440.
   */
  plan_start: number | null;
  plan_end: number | null;
  skipped: boolean;
  /** Set by the database at every change, so it works as a version. */
  updated_at: string;
  deleted_at: string | null;
};

export type RecordingRow = {
  id: string;
  block_id: string;
  started_at: string;
  ended_at: string | null;
  time_zone: string;
  updated_at: string;
  deleted_at: string | null;
};

/** Time without a recording that the person chose to leave blank. */
export type BlankRow = {
  id: string;
  day: Day;
  from_minute: number;
  to_minute: number;
  updated_at: string;
  deleted_at: string | null;
};

type Tables = {
  projects: ProjectRow;
  tasks: TaskRow;
  blocks: BlockRow;
  recordings: RecordingRow;
  blank_times: BlankRow;
};
type Table = keyof Tables;
const TABLES: Table[] = ["projects", "tasks", "blocks", "recordings", "blank_times"];

export type Rows = { [T in Table]: Record<string, Tables[T]> };
export type SavedRows = { [T in Table]: Tables[T][] };

/** The id of a row and only the columns to set. */
type Change<Row> = { id: string; version?: string } & Partial<
  Omit<Row, "id" | "updated_at">
>;

export type Changes = {
  /** Deleting one also deletes its tasks, and takes it off its blocks. */
  projects?: Change<ProjectRow>[];
  tasks?: Change<TaskRow>[];
  blocks?: Change<BlockRow>[];
  recordings?: (Change<RecordingRow> & { only_running?: true })[];
  blank_times?: Change<BlankRow>[];
  /** Ends whatever is recording first, also when another device started it. */
  stopRunningAt?: string;
};

export const noRows: Rows = {
  projects: {},
  tasks: {},
  blocks: {},
  recordings: {},
  blank_times: {},
};

/** What a new row has in the columns that a change leaves out. */
const unset = { created_at: "", updated_at: "", deleted_at: null };
const newRow: { [T in Table]: Partial<Tables[T]> } = {
  projects: { deadline: null, finished_at: null, ...unset },
  tasks: { due_on: null, done_at: null, ...unset },
  blocks: { project_id: null, area_id: null, task_id: null, skipped: false, ...unset },
  recordings: unset,
  blank_times: unset,
};

/** What else the database changes when a project or task is deleted. */
const CLEARED: { [T in Table]?: (keyof Tables[T])[] } = {
  tasks: ["deleted_at"],
  blocks: ["project_id", "task_id"],
};

/** Adds rows from the database. A row that is already newer here stays. */
export function mergeRows(rows: Rows, saved: Partial<SavedRows>): Rows {
  const next = { ...rows };
  for (const table of TABLES) {
    const incoming = saved[table];
    if (!incoming?.length) continue;
    const known: Record<string, { updated_at: string }> = { ...rows[table] };
    for (const row of incoming) {
      const have = known[row.id];
      // Both come from the same database in the same format, so text compares.
      if (!have || have.updated_at <= row.updated_at) known[row.id] = row;
    }
    Object.assign(next, { [table]: known });
  }
  return next;
}

const isRunning = (row: Pick<RecordingRow, "ended_at" | "deleted_at">) =>
  row.ended_at === null && row.deleted_at === null;

export const runningIn = (rows: Rows) =>
  Object.values(rows.recordings).find(
    (row) => isRunning(row) && rows.blocks[row.block_id]?.deleted_at === null,
  );

/** What the rows will look like once these changes are saved. */
export function withChanges(rows: Rows, changes: Changes): Rows {
  const next: Rows = {
    projects: { ...rows.projects },
    tasks: { ...rows.tasks },
    blocks: { ...rows.blocks },
    recordings: { ...rows.recordings },
    blank_times: { ...rows.blank_times },
  };
  if (changes.stopRunningAt) {
    const running = Object.values(next.recordings).find(isRunning);
    if (running && !changes.recordings?.some(({ id }) => id === running.id)) {
      next.recordings[running.id] = { ...running, ended_at: changes.stopRunningAt };
    }
  }
  for (const { id, deleted_at } of changes.projects ?? []) {
    if (!deleted_at) continue;
    for (const task of Object.values(next.tasks)) {
      if (task.project_id === id) next.tasks[task.id] = { ...task, deleted_at };
    }
    for (const block of Object.values(next.blocks)) {
      if (block.project_id === id) {
        next.blocks[block.id] = { ...block, project_id: null, task_id: null };
      }
    }
  }
  for (const { id, deleted_at } of changes.tasks ?? []) {
    if (!deleted_at) continue;
    for (const block of Object.values(next.blocks)) {
      if (block.task_id === id) next.blocks[block.id] = { ...block, task_id: null };
    }
  }
  for (const table of TABLES) {
    for (const { id, ...change } of changes[table] ?? []) {
      delete (change as { version?: string }).version;
      delete (change as { only_running?: true }).only_running;
      const row = next[table][id] ?? { id, ...newRow[table] };
      Object.assign(next[table], { [id]: { ...row, ...change } });
    }
  }
  return next;
}

/**
 * The changes that put everything back as it was before `changes` were saved.
 * They only fit the saved versions, so a later change is never lost.
 */
export function undoOf(
  before: Rows,
  changes: Changes,
  saved: SavedRows,
  now: string,
): Changes {
  const back: Record<Table, (Record<string, unknown> & { id: string })[]> = {
    projects: [],
    tasks: [],
    blocks: [],
    recordings: [],
    blank_times: [],
  };
  for (const table of TABLES) {
    for (const row of saved[table]) {
      const change = changes[table]?.find(({ id }) => id === row.id);
      const old = before[table][row.id];
      const base = { id: row.id, version: row.updated_at };
      if (!change && table === "recordings") {
        // Stopped because something else started.
        back[table].push({ ...base, ended_at: null });
      } else if (!change) {
        // Without a copy from before, there is nothing to put back.
        if (!old) continue;
        const columns = CLEARED[table]!.map((column) => [column, old[column as "id"]]);
        back[table].push({ ...base, ...Object.fromEntries(columns) });
      } else if (!old || (old.deleted_at && !row.deleted_at)) {
        back[table].push({ ...base, deleted_at: now });
      } else {
        const columns = Object.entries(old).filter(
          ([column]) => column in change && column !== "id",
        );
        back[table].push({ ...base, ...Object.fromEntries(columns) });
      }
    }
  }
  // Deleting a project takes its tasks along.
  back.tasks = back.tasks.filter(
    ({ id }) =>
      !back.projects.some(
        (project) =>
          project.deleted_at &&
          saved.tasks.some((task) => task.id === id && task.project_id === project.id),
      ),
  );
  // Only one timer can run, so the new one goes before the old one is back.
  const resumes = (change: Record<string, unknown>) => change.ended_at === null;
  back.recordings.sort((a, b) => Number(resumes(a)) - Number(resumes(b)));
  return back as Changes;
}
