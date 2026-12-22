import Link from "next/link";
import type { Day } from "@/lib/dates";
import type { DayNow } from "@/lib/day-view";
import { dueWords, tasksToPlan } from "@/lib/projects";
import { useDayStore } from "../day-store";
import { useDialogs } from "../dialogs";
import { TASK_DRAG } from "../use-plan-task";
import styles from "./today.module.css";

const SHOWN = 5;

/** Open tasks to drag onto the day, on PC. */
export function TasksToPlan({ day, dayNow }: { day: Day; dayNow: DayNow }) {
  const { rows } = useDayStore();
  const openDialog = useDialogs();
  const tasks = tasksToPlan(rows, dayNow).slice(0, SHOWN);
  const hasProjects = Object.values(rows.projects).some(({ deleted_at }) => !deleted_at);
  return (
    <section>
      <div className={styles.listHead}>
        <h2 className="hf-h2">Tasks to plan</h2>
        <Link className="hf-btn hf-btn-link" href="/projects">
          All projects
        </Link>
      </div>
      <p className={`hf-small ${tasks.length ? styles.listHint : ""}`}>
        {tasks.length
          ? "Drag one onto your day, or press Add"
          : hasProjects
            ? "Every open task is planned or done"
            : "Tasks from your projects show up here"}
      </p>
      {tasks.map(({ task, project }) => (
        <div
          className={`hf-item ${styles.task}`}
          key={task.id}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(TASK_DRAG, task.id);
            event.dataTransfer.effectAllowed = "copy";
          }}
        >
          <div className="hf-grow">
            <div className={`hf-strong ${styles.wrap}`}>{task.name}</div>
            <div className={`hf-small ${styles.wrap}`}>
              {project.name}, {dueWords(task)}
            </div>
          </div>
          <button
            type="button"
            className="hf-btn hf-btn-small"
            aria-label={`Add ${task.name} to a day`}
            onClick={() => openDialog({ kind: "add", day, taskId: task.id })}
          >
            Add
          </button>
        </div>
      ))}
    </section>
  );
}
