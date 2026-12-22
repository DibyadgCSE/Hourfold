"use client";

import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { now } from "@/lib/clock";
import { isDay } from "@/lib/dates";
import type { TaskRow } from "@/lib/day-rows";
import { useDayStore } from "../day-store";
import { FormButtons, FormFailure, useFormState } from "../form-fields";

type Problems = { name: string; due: string };

export function TaskDialog({ task, onClose }: { task: TaskRow; onClose: () => void }) {
  const { saveForm } = useDayStore();
  const [name, setName] = useState(task.name);
  const [due, setDue] = useState(task.due_on ?? "");
  const { form, problems, failure, busy, calm, refuse, run } =
    useFormState<Problems>(onClose);

  function submit() {
    const typed = name.trim();
    if (!typed) return refuse({ name: "Give the task a name." });
    if (due && !isDay(due)) return refuse({ due: "Pick a day." });
    const wanted = { name: typed, due_on: due || null };
    const columns = Object.entries(wanted).filter(
      ([column, value]) => task[column as keyof typeof wanted] !== value,
    );
    if (!columns.length) return onClose();
    return run("main", () =>
      saveForm({
        changes: { tasks: [{ id: task.id, ...Object.fromEntries(columns) }] },
        saved: "Changes saved",
        undone: "Changed back",
      }),
    );
  }

  const remove = () =>
    run("delete", () =>
      saveForm({
        changes: { tasks: [{ id: task.id, deleted_at: new Date(now()).toISOString() }] },
        saved: `${task.name} deleted. Its recorded time stays on the project.`,
        undone: `${task.name} is back`,
      }),
    );

  return (
    <Dialog title="Task" onClose={onClose}>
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
          autoComplete="off"
          maxLength={200}
          value={name}
          error={problems.name}
          onChange={({ target }) => setName(target.value)}
        />
        <Field
          label="Due date (optional)"
          type="date"
          value={due}
          error={problems.due}
          onChange={({ target }) => setDue(target.value)}
        />
        <FormFailure>{failure}</FormFailure>
        <FormButtons busy={busy} label="Save changes">
          <button
            type="button"
            className="hf-btn hf-btn-form"
            disabled={busy !== null}
            onClick={() => void remove()}
          >
            {busy === "delete" ? "Deleting" : "Delete task"}
          </button>
        </FormButtons>
      </form>
    </Dialog>
  );
}
