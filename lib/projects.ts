import { addDays, daysBetween, shortDay, startOfWeek, type Day } from "./dates";
import type { BlockRow, ProjectRow, RecordingRow, Rows, TaskRow } from "./day-rows";
import type { DayNow } from "./day-view";
import { endOf, momentAt, partOn, startOf } from "./moments";

export type Planned = { name: string; day: Day; start: number };

export type TaskView = {
  task: TaskRow;
  /** All the time that was recorded on it. */
  minutes: number;
  isRunning: boolean;
  /** The next time it is planned for. */
  planned: Planned | null;
};

/** One recorded stretch of time and the block it belongs to. */
export type Session = { block: BlockRow; recording: RecordingRow; minutes: number };

export type ProjectView = {
  project: ProjectRow;
  open: TaskView[];
  done: TaskView[];
  minutes: number;
  /** The days of this week, for the person whose week it is. */
  week: { day: Day; minutes: number }[];
  weekMinutes: number;
  next: Planned | null;
  /** What is recording on it now. */
  running: string | null;
  /** Newest first. */
  sessions: Session[];
};

const isHere = (row: { deleted_at: string | null } | undefined) => row?.deleted_at === null;

/** The project a block belongs to, unless it was deleted. */
export function projectOf(rows: Rows, block: Pick<BlockRow, "project_id">) {
  const project = block.project_id ? rows.projects[block.project_id] : undefined;
  return isHere(project) ? project! : null;
}

/** The task a block is about, unless it was deleted. */
export function taskOf(rows: Rows, block: Pick<BlockRow, "project_id" | "task_id">) {
  const task = block.task_id ? rows.tasks[block.task_id] : undefined;
  return isHere(task) && projectOf(rows, block) ? task! : null;
}

function recordingsByBlock(rows: Rows) {
  const byBlock = new Map<string, RecordingRow[]>();
  for (const recording of Object.values(rows.recordings)) {
    if (!isHere(recording)) continue;
    const list = byBlock.get(recording.block_id);
    if (list) list.push(recording);
    else byBlock.set(recording.block_id, [recording]);
  }
  return byBlock;
}

/** The plan of a block that is still to be done, or null. */
function planAhead(block: BlockRow, recordings: RecordingRow[], now: DayNow): Planned | null {
  if (block.plan_start === null || block.plan_end === null) return null;
  if (recordings.length || block.skipped) return null;
  const isOver =
    block.day < now.today || (block.day === now.today && block.plan_end <= now.minute);
  return isOver ? null : { name: block.name, day: block.day, start: block.plan_start };
}

const earlier = (a: Planned | null, b: Planned | null) => {
  if (!a || !b) return a ?? b;
  return a.day < b.day || (a.day === b.day && a.start <= b.start) ? a : b;
};

const byCreation = (
  a: { id: string; created_at: string },
  b: { id: string; created_at: string },
) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

/** Every project with its tasks and time. Needs all blocks of the projects. */
export function projectsFrom(rows: Rows, now: DayNow, weekStartsOn: number): ProjectView[] {
  const firstDay = startOfWeek(now.today, weekStartsOn);
  const days = Array.from({ length: 7 }, (_, i) => addDays(firstDay, i));
  // Two days early, so it is before this week began in any time zone.
  const nearWeek = momentAt(addDays(firstDay, -2), 0, "UTC");

  const views = new Map<string, ProjectView>();
  for (const project of Object.values(rows.projects).filter(isHere).sort(byCreation)) {
    views.set(project.id, {
      project,
      open: [],
      done: [],
      minutes: 0,
      week: days.map((day) => ({ day, minutes: 0 })),
      weekMinutes: 0,
      next: null,
      running: null,
      sessions: [],
    });
  }
  const tasks = new Map<string, TaskView>();
  for (const task of Object.values(rows.tasks).filter(isHere).sort(byCreation)) {
    const project = views.get(task.project_id);
    if (!project) continue;
    const view = { task, minutes: 0, isRunning: false, planned: null };
    tasks.set(task.id, view);
    (task.done_at ? project.done : project.open).push(view);
  }

  const byBlock = recordingsByBlock(rows);
  for (const block of Object.values(rows.blocks)) {
    const view = block.project_id && isHere(block) && views.get(block.project_id);
    if (!view) continue;
    const task = block.task_id ? tasks.get(block.task_id) : undefined;
    const recordings = byBlock.get(block.id) ?? [];
    const planned = planAhead(block, recordings, now);
    view.next = earlier(view.next, planned);
    if (task) task.planned = earlier(task.planned, planned);
    for (const recording of recordings) {
      const end = endOf(recording, now.moment);
      const minutes = (end - startOf(recording)) / 60_000;
      view.minutes += minutes;
      view.sessions.push({ block, recording, minutes });
      if (task) task.minutes += minutes;
      if (recording.ended_at === null) {
        view.running = block.name;
        if (task) task.isRunning = true;
      }
      if (end < nearWeek) continue;
      for (const day of view.week) {
        const part = partOn(day.day, recording, now.moment);
        if (!part) continue;
        day.minutes += part.minutes;
        view.weekMinutes += part.minutes;
      }
    }
  }
  for (const { sessions, done } of views.values()) {
    sessions.sort((a, b) => startOf(b.recording) - startOf(a.recording));
    done.sort((a, b) => b.task.done_at!.localeCompare(a.task.done_at!));
  }
  return [...views.values()];
}

export type TaskToPlan = { task: TaskRow; project: ProjectRow };

/** Tasks that are not done, planned or recording now. The first due comes first. */
export function tasksToPlan(rows: Rows, now: DayNow): TaskToPlan[] {
  const byBlock = recordingsByBlock(rows);
  const taken = new Set<string>();
  for (const block of Object.values(rows.blocks)) {
    if (!block.task_id || !isHere(block)) continue;
    const recordings = byBlock.get(block.id) ?? [];
    if (
      recordings.some(({ ended_at }) => ended_at === null) ||
      planAhead(block, recordings, now)
    ) {
      taken.add(block.task_id);
    }
  }
  const due = ({ task }: TaskToPlan) => task.due_on ?? "9999";
  return Object.values(rows.tasks)
    .flatMap((task) => {
      const project = rows.projects[task.project_id];
      const isOpen = isHere(task) && !task.done_at && !taken.has(task.id);
      return isOpen && project && isHere(project) && !project.finished_at
        ? [{ task, project }]
        : [];
    })
    .sort((a, b) => due(a).localeCompare(due(b)) || byCreation(a.task, b.task));
}

/** "due Fri 1 Jan" or "no due date" */
export const dueWords = ({ due_on }: Pick<TaskRow, "due_on">) =>
  due_on ? `due ${shortDay(due_on)}` : "no due date";

/** How far away a deadline is. */
export function daysLeft(deadline: Day, today: Day) {
  const days = daysBetween(today, deadline);
  const count = Math.abs(days);
  const words = `${count} ${count === 1 ? "day" : "days"}`;
  if (days < 0) return { isLate: true, words: `${words} late` };
  return { isLate: false, words: days === 0 ? "Today" : `${words} left` };
}
