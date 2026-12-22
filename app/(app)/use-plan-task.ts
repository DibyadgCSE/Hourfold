"use client";

import { dayWord, type Day } from "@/lib/dates";
import { toClock } from "@/lib/time";
import { useDayNow, useDayStore } from "./day-store";

/** What a dragged task carries, so nothing else can be dropped on a day. */
export const TASK_DRAG = "application/x-hourfold-task";
/** How long a task is planned for when nobody chose a time. */
export const TASK_LENGTH = 60;

/** Puts a task on a day in one step. */
export function usePlanTask() {
  const { rows, save } = useDayStore();
  const { today } = useDayNow();
  return (taskId: string, day: Day, start: number) => {
    const task = rows.tasks[taskId];
    if (!task || task.deleted_at) return;
    void save({
      changes: {
        blocks: [
          {
            id: crypto.randomUUID(),
            day,
            name: task.name,
            project_id: task.project_id,
            task_id: task.id,
            plan_start: start,
            plan_end: start + TASK_LENGTH,
          },
        ],
      },
      saved: `${task.name} planned for ${dayWord(day, today)} at ${toClock(start)}`,
      undone: `${task.name} removed again`,
    });
  };
}
