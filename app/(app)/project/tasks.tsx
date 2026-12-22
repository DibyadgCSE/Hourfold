"use client";

import { useRef, useState } from "react";
import { focusPageTitle } from "@/components/focus";
import { now } from "@/lib/clock";
import { dayWord, isDay, shortDay, type Day } from "@/lib/dates";
import type { TaskRow } from "@/lib/day-rows";
import type { ProjectView, TaskView } from "@/lib/projects";
import { duration, toClock } from "@/lib/time";
import { useDayStore } from "../day-store";
import { useDialogs } from "../dialogs";
import { FormFailure, useFormState } from "../form-fields";
import styles from "./project.module.css";
import { TaskDialog } from "./task-dialog";

export function Tasks({ view, today }: { view: ProjectView; today: Day }) {
  const { project, open, done } = view;
  const [showsDone, setShowsDone] = useState(false);
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const item = (view: TaskView) => (
    <TaskItem
      key={view.task.id}
      view={view}
      today={today}
      onOpen={() => setEditing(view.task)}
    />
  );
  return (
    <section className="hf-panel" aria-label="Tasks">
      <NewTask projectId={project.id} />
      {open.length > 0 ? (
        <ul className={styles.tasks}>{open.map(item)}</ul>
      ) : (
        <p className={`hf-small ${styles.none}`}>No open tasks</p>
      )}
      {done.length > 0 && (
        <div className={styles.done}>
          <button
            type="button"
            className="hf-btn hf-btn-link"
            aria-expanded={showsDone}
            onClick={() => setShowsDone(!showsDone)}
          >
            {showsDone ? "Hide" : "Show"} {done.length} done
          </button>
          {showsDone && <ul className={styles.tasks}>{done.map(item)}</ul>}
        </div>
      )}
      {editing && <TaskDialog task={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function NewTask({ projectId }: { projectId: string }) {
  const { saveForm } = useDayStore();
  const nameField = useRef<HTMLInputElement>(null);
  // Kept until it is saved, so trying again cannot add the task twice.
  const [id, setId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const { form, problems, failure, busy, calm, refuse, run } = useFormState<{
    name: string;
    due: string;
  }>(() => {
    setId(crypto.randomUUID());
    setName("");
    setDue("");
    nameField.current?.focus();
  });

  function submit() {
    const typed = name.trim();
    if (!typed) return refuse({ name: "Give the task a name." });
    if (due && !isDay(due)) return refuse({ due: "Pick a day." });
    return run("main", () =>
      saveForm({
        changes: {
          tasks: [{ id, project_id: projectId, name: typed, due_on: due || null }],
        },
        saved: `${typed} added`,
        undone: `${typed} removed again`,
      }),
    );
  }

  const problem = problems.name ?? problems.due;
  const describedBy = problem ? "new-task-problem" : undefined;
  return (
    <form
      ref={form}
      className={styles.newTask}
      noValidate
      aria-label="New task"
      onChange={calm}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className={`hf-field ${styles.newName}`}>
        <input
          ref={nameField}
          aria-label="New task"
          placeholder="Add a task"
          autoComplete="off"
          maxLength={200}
          value={name}
          aria-invalid={problems.name ? true : undefined}
          aria-describedby={describedBy}
          onChange={({ target }) => setName(target.value)}
        />
      </div>
      <div className={`hf-field ${styles.newDue}`}>
        <input
          type="date"
          aria-label="Due date, optional"
          value={due}
          aria-invalid={problems.due ? true : undefined}
          aria-describedby={describedBy}
          onChange={({ target }) => setDue(target.value)}
        />
      </div>
      <button
        className={`hf-btn hf-btn-main ${styles.newButton}`}
        disabled={busy !== null}
      >
        {busy ? "Adding" : "Add task"}
      </button>
      {problem && (
        <p className={styles.problem} id="new-task-problem" role="alert">
          {problem}
        </p>
      )}
      <FormFailure>{failure}</FormFailure>
    </form>
  );
}

function TaskItem({
  view,
  today,
  onOpen,
}: {
  view: TaskView;
  today: Day;
  onOpen: () => void;
}) {
  const { task, minutes } = view;
  const { save } = useDayStore();
  const openDialog = useDialogs();
  const line = useRef<HTMLLIElement>(null);
  const isDone = task.done_at !== null;
  const spent = minutes >= 1 && `${duration(Math.round(minutes))} spent`;

  function toggle() {
    // The task moves to the other list, so the focus goes to its neighbour.
    const item = line.current;
    const neighbour = item?.nextElementSibling ?? item?.previousElementSibling;
    const next = neighbour?.querySelector<HTMLElement>("input");
    if (next) next.focus();
    else focusPageTitle();
    void save({
      changes: {
        tasks: [{ id: task.id, done_at: isDone ? null : new Date(now()).toISOString() }],
      },
      saved: isDone ? `${task.name} is open again` : `${task.name} done`,
      undone: isDone ? `${task.name} is done again` : `${task.name} is open again`,
    });
  }

  return (
    <li ref={line} className={`hf-item ${isDone ? styles.isDone : ""}`}>
      <label className={`hf-check ${styles.tick}`}>
        <input
          type="checkbox"
          checked={isDone}
          aria-label={`${task.name}, done`}
          onChange={toggle}
        />
      </label>
      <div className="hf-grow">
        <button
          type="button"
          className={`${styles.taskName} ${styles.wrap}`}
          onClick={onOpen}
        >
          {task.name}
        </button>
        <div className="hf-small">
          {!isDone && <State view={view} today={today} />}
          {!isDone && spent && ", "}
          {spent}
        </div>
      </div>
      {!isDone && (
        <button
          type="button"
          className="hf-btn hf-btn-small"
          aria-label={`Add to day, ${task.name}`}
          onClick={() => openDialog({ kind: "add", day: today, taskId: task.id })}
        >
          <span>
            Add<span className={styles.onPc}> to day</span>
          </span>
        </button>
      )}
    </li>
  );
}

function State({ view, today }: { view: TaskView; today: Day }) {
  const { task, isRunning, planned } = view;
  if (isRunning) return <span className={styles.live}>Recording now</span>;
  if (planned) {
    return (
      <span className={styles.live}>
        Planned {dayWord(planned.day, today)} {toClock(planned.start)}
      </span>
    );
  }
  if (!task.due_on) return "No due date";
  return (
    <span className={task.due_on < today ? "hf-over" : undefined}>
      Due {shortDay(task.due_on)}
    </span>
  );
}
