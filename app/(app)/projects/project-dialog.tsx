"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { now } from "@/lib/clock";
import { isDay } from "@/lib/dates";
import type { ProjectRow } from "@/lib/day-rows";
import { useDayStore } from "../day-store";
import { FormButtons, FormFailure, useFormState } from "../form-fields";
import styles from "./project-dialog.module.css";

type Problems = { name: string; deadline: string };

const newTask = () => ({ id: crypto.randomUUID(), name: "" });

/** Makes a project with its first tasks, or changes one. */
export function ProjectDialog({
  project,
  onClose,
}: {
  project: ProjectRow | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { saveForm } = useDayStore();
  // Made once, so trying again after a lost answer cannot add it twice.
  const [newId] = useState(() => crypto.randomUUID());
  // What it was when it was opened, so the form only sends what was changed.
  const [before] = useState(project);
  const [name, setName] = useState(before?.name ?? "");
  const [deadline, setDeadline] = useState(before?.deadline ?? "");
  const [tasks, setTasks] = useState(() => [newTask()]);
  const { form, problems, failure, busy, calm, refuse, run } =
    useFormState<Problems>(onClose);

  function submit() {
    const found: Partial<Problems> = {};
    const typed = name.trim();
    if (!typed) found.name = "Give the project a name.";
    if (deadline && !isDay(deadline)) found.deadline = "Pick a day.";
    if (Object.keys(found).length) return refuse(found);
    const wanted = { name: typed, deadline: deadline || null };

    if (before) {
      const columns = Object.entries(wanted).filter(
        ([column, value]) => before[column as keyof typeof wanted] !== value,
      );
      if (!columns.length) return onClose();
      return run("main", () =>
        saveForm({
          changes: { projects: [{ id: before.id, ...Object.fromEntries(columns) }] },
          saved: "Changes saved",
          undone: "Changed back",
        }),
      );
    }
    return run("main", async () => {
      const failed = await saveForm({
        changes: {
          projects: [{ id: newId, ...wanted }],
          tasks: tasks
            .map((task) => ({ ...task, name: task.name.trim(), project_id: newId }))
            .filter(({ name }) => name),
        },
        saved: `${typed} created`,
        undone: `${typed} removed again`,
      });
      if (!failed) router.push(`/project?id=${newId}`);
      return failed;
    });
  }

  const remove = ({ id, name }: ProjectRow) =>
    run("delete", async () => {
      const failed = await saveForm({
        changes: { projects: [{ id, deleted_at: new Date(now()).toISOString() }] },
        saved: `${name} deleted. Its recorded time stays, without a label.`,
        undone: `${name} is back`,
      });
      if (!failed) router.push("/projects");
      return failed;
    });

  function addTask() {
    flushSync(() => setTasks([...tasks, newTask()]));
    form.current?.querySelector<HTMLElement>("[data-task]:last-of-type input")?.focus();
  }

  return (
    <Dialog title={before ? "Edit project" : "New project"} onClose={onClose}>
      <form
        ref={form}
        noValidate
        onChange={calm}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Name"
          placeholder="What are you working on?"
          autoComplete="off"
          maxLength={200}
          value={name}
          error={problems.name}
          onChange={({ target }) => setName(target.value)}
        />
        <Field
          label="Deadline (optional)"
          type="date"
          value={deadline}
          error={problems.deadline}
          onChange={({ target }) => setDeadline(target.value)}
        />
        {!before && (
          <div className={styles.tasks}>
            {tasks.map((task, i) => (
              <div key={task.id} data-task>
                <Field
                  label={i ? `Task ${i + 1}` : "First tasks (optional)"}
                  placeholder="Add a task"
                  autoComplete="off"
                  maxLength={200}
                  value={task.name}
                  onChange={({ target }) =>
                    setTasks(
                      tasks.map((other) =>
                        other.id === task.id ? { ...other, name: target.value } : other,
                      ),
                    )
                  }
                />
              </div>
            ))}
          </div>
        )}
        {!before && (
          <button
            type="button"
            className={`hf-btn hf-btn-link ${styles.more}`}
            onClick={addTask}
          >
            Add another task
          </button>
        )}
        <FormFailure>{failure}</FormFailure>
        <FormButtons busy={busy} label={before ? "Save changes" : "Create project"}>
          {before && (
            <button
              type="button"
              className="hf-btn hf-btn-form"
              disabled={busy !== null}
              onClick={() => void remove(before)}
            >
              {busy === "delete" ? "Deleting" : "Delete project"}
            </button>
          )}
        </FormButtons>
      </form>
    </Dialog>
  );
}
