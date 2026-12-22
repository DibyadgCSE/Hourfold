"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import { MINUTES_IN_DAY, fromClock, fromEndClock, toField } from "@/lib/time";
import type { Span } from "@/lib/day-plan";
import { useAppData } from "./app-data";
import styles from "./form-fields.module.css";

/** What the two time fields hold, and the length to keep when one moves. */
export type Times = { from: string; to: string; length: number };
export type TimeProblem = { at: "from" | "to"; words: string };

export const timesOf = ({ start, end }: Span): Times => ({
  from: toField(start),
  to: toField(end),
  length: end - start,
});

/** Moving the start keeps the length, so a block can be moved in one step. */
export function withFrom(times: Times, from: string): Times {
  const start = fromClock(from);
  if (start === null) return { ...times, from };
  const end = Math.min(MINUTES_IN_DAY, start + times.length);
  return { ...times, from, to: toField(end) };
}

export function withTo(times: Times, to: string): Times {
  const start = fromClock(times.from);
  const end = fromEndClock(to);
  const length = start !== null && end !== null ? end - start : 0;
  return { ...times, to, length: length > 0 ? length : times.length };
}

export const END_FIRST = "The end needs to be after the start.";
export const NOT_YET = "That time has not happened yet.";

/** The two times in minutes, or which one is missing. */
export function readTimes(
  times: Times,
): (Span & { problem?: undefined }) | { problem: TimeProblem } {
  const start = fromClock(times.from);
  const end = fromEndClock(times.to);
  if (start !== null && end !== null) return { start, end };
  return { problem: { at: start === null ? "from" : "to", words: "Fill in both times." } };
}

/** The same for a plan, which stays inside its day. */
export function readPlan(times: Times) {
  const read = readTimes(times);
  if (!read.problem && read.end <= read.start) {
    return { problem: { at: "to", words: END_FIRST } satisfies TimeProblem };
  }
  return read;
}

export function TimeRow({
  labels = { from: "From", to: "To" },
  times,
  onChange,
  problem,
  isRunning = false,
  children,
}: {
  labels?: { from: string; to: string };
  times: Times;
  onChange: (times: Times) => void;
  problem?: TimeProblem;
  /** Shows that there is no end yet. */
  isRunning?: boolean;
  /** A button beside the fields. */
  children?: React.ReactNode;
}) {
  const problemId = useId();
  const input = (at: "from" | "to") => ({
    type: "time",
    className: "hf-mono",
    value: times[at],
    "aria-invalid": problem?.at === at ? true : undefined,
    "aria-describedby": problem?.at === at ? problemId : undefined,
  });
  return (
    <div>
      <div className={`hf-row ${styles.times}`}>
        <Field
          label={labels.from}
          {...input("from")}
          onChange={({ target }) =>
            onChange(
              isRunning ? { ...times, from: target.value } : withFrom(times, target.value),
            )
          }
        />
        {isRunning ? (
          <div className="hf-field">
            {labels.to}
            <div className={styles.running}>recording now</div>
          </div>
        ) : (
          <Field
            label={labels.to}
            {...input("to")}
            onChange={({ target }) => onChange(withTo(times, target.value))}
          />
        )}
        {children}
      </div>
      {problem && (
        <p className={styles.problem} id={problemId} role="alert">
          {problem.words}
        </p>
      )}
    </div>
  );
}

export function AreaField({
  areaId,
  onChange,
}: {
  areaId: string;
  onChange: (areaId: string) => void;
}) {
  const { areas, allAreas } = useAppData();
  const id = useId();
  // A block keeps an area that was removed later, until another is chosen.
  const removed = allAreas.find(
    (area) => area.id === areaId && area.archived_at !== null,
  );
  return (
    <div className="hf-field">
      <label htmlFor={id}>Area</label>
      <select id={id} value={areaId} onChange={({ target }) => onChange(target.value)}>
        <option value="">No label</option>
        {[...areas, ...(removed ? [removed] : [])].map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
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
