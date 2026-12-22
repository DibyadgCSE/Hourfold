import { compareWithServer } from "./clock";
import { addDays, type Day } from "./dates";
import type {
  BlankRow,
  BlockRow,
  ProjectRow,
  RecordingRow,
  SavedRows,
  TaskRow,
} from "./day-rows";
import { supabase } from "./supabase";

const PROJECT =
  "id, name, deadline, finished_at, created_at, updated_at, deleted_at";
const TASK =
  "id, project_id, name, due_on, done_at, created_at, updated_at, deleted_at";
const BLOCK =
  "id, day, name, project_id, area_id, task_id, plan_start, plan_end, skipped, updated_at, deleted_at";
const RECORDING =
  "id, block_id, started_at, ended_at, time_zone, updated_at, deleted_at";
const BLANK = "id, day, from_minute, to_minute, updated_at, deleted_at";

/** The most rows Supabase sends at once. */
const PAGE = 1000;
type BlockWithRecordings = BlockRow & { recordings: RecordingRow[] };

const splitBlocks = (found: BlockWithRecordings[]): Partial<SavedRows> => ({
  blocks: found,
  recordings: found.flatMap(({ recordings }) => recordings),
});

export async function fetchWeek(week: Day): Promise<Partial<SavedRows>> {
  const lastDay = addDays(week, 6);
  const [blocks, blanks] = await Promise.all([
    supabase()
      .from("blocks")
      .select(`${BLOCK}, recordings(${RECORDING})`)
      .is("deleted_at", null)
      // Recordings from the evening before can go on after midnight.
      .gte("day", addDays(week, -1))
      .lte("day", lastDay)
      .overrideTypes<BlockWithRecordings[], { merge: false }>()
      .throwOnError(),
    supabase()
      .from("blank_times")
      .select(BLANK)
      .is("deleted_at", null)
      .gte("day", week)
      .lte("day", lastDay)
      .overrideTypes<BlankRow[], { merge: false }>()
      .throwOnError(),
  ]);
  return { ...splitBlocks(blocks.data), blank_times: blanks.data };
}

/** Every row of a list that can be longer than Supabase sends at once. */
async function inPages<Row>(
  page: (from: number, to: number) => PromiseLike<{ data: Row[] }>,
) {
  const rows: Row[] = [];
  for (;;) {
    const { data } = await page(rows.length, rows.length + PAGE - 1);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** All projects and tasks, and the plans for them from this day on. */
export async function fetchProjects(from: Day): Promise<Partial<SavedRows>> {
  const [projects, tasks, plans] = await Promise.all([
    inPages((first, last) =>
      supabase()
        .from("projects")
        .select(PROJECT)
        .is("deleted_at", null)
        .order("id")
        .range(first, last)
        .overrideTypes<ProjectRow[], { merge: false }>()
        .throwOnError(),
    ),
    inPages((first, last) =>
      supabase()
        .from("tasks")
        .select(TASK)
        .is("deleted_at", null)
        .order("id")
        .range(first, last)
        .overrideTypes<TaskRow[], { merge: false }>()
        .throwOnError(),
    ),
    fetchProjectBlocks(from),
  ]);
  return { projects, tasks, ...plans };
}

/** The blocks of all projects with their time, from this day on or ever. */
export async function fetchProjectBlocks(from?: Day): Promise<Partial<SavedRows>> {
  const found = await inPages((first, last) => {
    const query = supabase()
      .from("blocks")
      .select(`${BLOCK}, recordings(${RECORDING})`)
      .is("deleted_at", null)
      .not("project_id", "is", null);
    return (from ? query.gte("day", from) : query)
      .order("id")
      .range(first, last)
      .overrideTypes<BlockWithRecordings[], { merge: false }>()
      .throwOnError();
  });
  return splitBlocks(found);
}

/** The timer can belong to any day, so it is not part of a week. */
export async function fetchRunning(): Promise<Partial<SavedRows>> {
  const { data } = await supabase()
    .from("blocks")
    .select(`${BLOCK}, recordings!inner(${RECORDING})`)
    .is("deleted_at", null)
    .is("recordings.ended_at", null)
    .is("recordings.deleted_at", null)
    .overrideTypes<BlockWithRecordings[], { merge: false }>()
    .throwOnError();
  return splitBlocks(data);
}

export async function fetchServerTime() {
  const asked = Date.now();
  const { data } = await supabase().rpc("server_time").throwOnError();
  compareWithServer(data, asked, Date.now());
  return Date.parse(data);
}

/** Every row that changed after this moment, deleted ones too. */
export async function fetchChangedSince(moment: number): Promise<SavedRows> {
  async function all<Row extends { updated_at: string }>(table: string, columns: string) {
    const rows: Row[] = [];
    let since = new Date(moment).toISOString();
    for (;;) {
      const { data } = await supabase()
        .from(table)
        .select(columns)
        .gte("updated_at", since)
        .order("updated_at")
        .limit(PAGE)
        .overrideTypes<Row[], { merge: false }>()
        .throwOnError();
      rows.push(...data);
      const last = data.at(-1)?.updated_at;
      if (data.length < PAGE || !last || last === since) return rows;
      since = last;
    }
  }
  const [projects, tasks, blocks, recordings, blank_times] = await Promise.all([
    all<ProjectRow>("projects", PROJECT),
    all<TaskRow>("tasks", TASK),
    all<BlockRow>("blocks", BLOCK),
    all<RecordingRow>("recordings", RECORDING),
    all<BlankRow>("blank_times", BLANK),
  ]);
  return { projects, tasks, blocks, recordings, blank_times };
}
