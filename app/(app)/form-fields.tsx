"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { TimeField } from "@/components/time-field";
import { now } from "@/lib/clock";
import { addDays, dayOf, shortDay, type Day } from "@/lib/dates";
import { wallClock, type Moment } from "@/lib/moments";
import {
  MINUTES_IN_DAY,
  endAfter,
  fromClock,
  fromEndClock,
  toClock,
  toEndField,
  toField,
} from "@/lib/time";
import type { Span } from "@/lib/day-plan";
import type { BlockRow } from "@/lib/day-rows";
import { projectOf } from "@/lib/projects";
import { useAppData } from "./app-data";
import { useDayStore } from "./day-store";
import styles from "./form-fields.module.css";

/** What the two time fields hold, and the length to keep when one moves. */
export type Times = { from: string; to: string; length: number };
export type TimeProblem = { at: "from" | "to"; words: string };

export const timesOf = ({ start, end }: Span): Times => ({
  from: toField(start),
  to: toEndField(end),
  length: end - start,
});

/** Moving the start keeps the length, so a block can be moved in one step. */
export function withFrom(times: Times, from: string): Times {
  const start = fromClock(from);
  if (start === null) return { ...times, from };
  const end = start + times.length;
  const isTooLong = end > MINUTES_IN_DAY && endAfter(start, end - MINUTES_IN_DAY) === null;
  return { ...times, from, to: toEndField(isTooLong ? MINUTES_IN_DAY : end) };
}

export function withTo(times: Times, to: string): Times {
  const start = fromClock(times.from);
  const end = fromEndClock(to);
  const until = start !== null && end !== null ? endAfter(start, end) : null;
  return { ...times, to, length: until !== null ? until - start! : times.length };
}

export const noLabel: Label = { project_id: null, area_id: null };

export const END_FIRST = "The end needs to be after the start.";

/** Names the day, because the form can be about another day than today. */
export function notYet(end: Moment, timeZone: string) {
  let { day, minute } = wallClock(end, timeZone);
  if (minute === 0) [day, minute] = [addDays(day, -1), MINUTES_IN_DAY];
  const when = day === dayOf(new Date(now())) ? "today" : `on ${shortDay(day)}`;
  return `${toClock(minute)} ${when} has not happened yet.`;
}

type ReadTimes = (Span & { problem?: undefined }) | { problem: TimeProblem };

/** The two times in minutes, or which one is missing. */
export function readTimes(times: Times): ReadTimes {
  const start = fromClock(times.from);
  const end = fromEndClock(times.to);
  if (start !== null && end !== null) return { start, end };
  return { problem: { at: start === null ? "from" : "to", words: "Fill in both times, such as 09:30." } };
}

/** The same for a plan. One that ends on the next day has an end past 1440. */
export function readPlan(times: Times): ReadTimes {
  const read = readTimes(times);
  if (read.problem) return read;
  const end = endAfter(read.start, read.end);
  if (end === null) {
    return { problem: { at: "to", words: END_FIRST } };
  }
  return { start: read.start, end };
}

/** Says which day the times are on, where the form's own day does not. */
function dayHint(times: Times, day: Day, formDay: Day, isRunning: boolean) {
  const read = readPlan(times);
  const endsNextDay = !isRunning && !read.problem && read.end > MINUTES_IN_DAY;
  if (endsNextDay) return `Ends the next day, ${shortDay(addDays(day, 1))}`;
  return day === formDay ? null : `On the next day, ${shortDay(day)}`;
}

export function TimeRow({
  labels = { from: "From", to: "To" },
  times,
  onChange,
  problem,
  isRunning = false,
  day,
  formDay = day,
  children,
}: {
  labels?: { from: string; to: string };
  times: Times;
  onChange: (times: Times) => void;
  problem?: TimeProblem;
  /** Shows that there is no end yet. */
  isRunning?: boolean;
  /** The day it starts. Null while none is filled in. */
  day: Day | null;
  /** The day in the form, when that can be another one. */
  formDay?: Day | null;
  /** A button beside the fields. */
  children?: React.ReactNode;
}) {
  const problemId = useId();
  const hintId = useId();
  const hint = day && formDay && dayHint(times, day, formDay, isRunning);
  const input = (at: "from" | "to") => ({
    value: times[at],
    "aria-invalid": problem?.at === at ? true : undefined,
    "aria-describedby": problem?.at === at ? problemId : hint ? hintId : undefined,
  });
  return (
    <div>
      <div className={`hf-row ${styles.times}`}>
        <TimeField
          label={labels.from}
          {...input("from")}
          onChange={(from) =>
            onChange(isRunning ? { ...times, from } : withFrom(times, from))
          }
        />
        {isRunning ? (
          <div className="hf-field">
            {labels.to}
            <div className={styles.running}>recording now</div>
          </div>
        ) : (
          <TimeField
            label={labels.to}
            isEnd
            {...input("to")}
            onChange={(to) => onChange(withTo(times, to))}
          />
        )}
        {children}
      </div>
      {hint && (
        <p className={`hf-small ${styles.hint}`} id={hintId}>
          {hint}
        </p>
      )}
      {problem && (
        <p className={styles.problem} id={problemId} role="alert">
          {problem.words}
        </p>
      )}
    </div>
  );
}

/** The project or the area that time is spent on. Never both. */
export type Label = Pick<BlockRow, "project_id" | "area_id">;

export function LabelField({
  label,
  onChange,
}: {
  label: Label;
  onChange: (label: Label) => void;
}) {
  const { areas, allAreas } = useAppData();
  const { rows } = useDayStore();
  const id = useId();
  // A block keeps a finished project or a removed area until another is chosen.
  const projects = Object.values(rows.projects)
    .filter(
      (project) =>
        !project.deleted_at && (!project.finished_at || project.id === label.project_id),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const removed = allAreas.find(
    (area) => area.id === label.area_id && area.archived_at !== null,
  );
  const options = [...areas, ...(removed ? [removed] : [])].map(({ id, name }) => (
    <option key={id} value={`area ${id}`}>
      {name}
    </option>
  ));
  const value = projectOf(rows, label)
    ? `project ${label.project_id}`
    : label.area_id
      ? `area ${label.area_id}`
      : "";
  return (
    <div className="hf-field">
      <label htmlFor={id}>Project or area</label>
      <select
        id={id}
        value={value}
        onChange={({ target }) => {
          const [kind, id = null] = target.value.split(" ");
          onChange({
            project_id: kind === "project" ? id : null,
            area_id: kind === "area" ? id : null,
          });
        }}
      >
        <option value="">No label</option>
        {projects.length > 0 && (
          <optgroup label="Projects">
            {projects.map(({ id, name }) => (
              <option key={id} value={`project ${id}`}>
                {name}
              </option>
            ))}
          </optgroup>
        )}
        {options.length > 0 && <optgroup label="Areas">{options}</optgroup>}
      </select>
    </div>
  );
}

/**
 * What the forms share: one save at a time, the message when it fails, and
 * focus on the first field that needs attention.
 */
export function useFormState<Problems extends object>(onSaved: () => void) {
  const form = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Partial<Problems>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  return {
    form,
    problems,
    failure,
    busy,
    calm() {
      setProblems({});
      setFailure("");
    },
    refuse(problems: Partial<Problems>) {
      flushSync(() => setProblems(problems));
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    },
    /** `action` resolves to what went wrong, or to null. */
    async run(label: string, action: () => Promise<string | null>) {
      if (busy) return;
      setBusy(label);
      setFailure("");
      const failed = await action();
      setBusy(null);
      if (failed) setFailure(failed);
      else onSaved();
    },
  };
}

export function FormFailure({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p className="hf-notice hf-notice-bad" role="alert">
      {children}
    </p>
  );
}

export function FormButtons({
  busy,
  label,
  busyLabel = "Saving",
  children,
}: {
  busy: string | null;
  label: string;
  busyLabel?: string;
  /** A second button, before the main one. */
  children?: React.ReactNode;
}) {
  return (
    <div className={`hf-row ${styles.actions}`}>
      {children}
      <button className="hf-btn hf-btn-main hf-btn-form" disabled={busy !== null}>
        {busy === "main" ? busyLabel : label}
      </button>
    </div>
  );
}
