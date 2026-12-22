"use client";

import { useId, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { dayOf, isDay, type Day } from "@/lib/dates";
import { freeHour, type Span } from "@/lib/day-plan";
import { fromClock, fromEndClock, MINUTES_IN_DAY, toField } from "@/lib/time";
import { useNow } from "@/components/use-now";
import { useAppData } from "./app-data";
import { useBlocks, useDay, type Block, type BlockValues } from "./blocks";
import styles from "./block-dialogs.module.css";

type Problems = { name?: string; day?: string; from?: string; to?: string };
/** What is in the fields. The times are null until the person changes them. */
type Entered = { name: string; areaId: string; day: string; times: Times | null };
type Times = { from: string; to: string; length: number };

const timesOf = ({ start, end }: Span): Times => ({
  from: toField(start),
  to: toField(end),
  length: end - start,
});

/** Moving the start keeps the length, so a block can be moved in one step. */
function withFrom(times: Times, from: string): Times {
  const start = fromClock(from);
  if (start === null) return { ...times, from };
  const end = Math.min(MINUTES_IN_DAY, start + times.length);
  return { ...times, from, to: toField(end) };
}

function withTo(times: Times, to: string): Times {
  const start = fromClock(times.from);
  const end = fromEndClock(to);
  const length = start !== null && end !== null ? end - start : 0;
  return { ...times, to, length: length > 0 ? length : times.length };
}

function check(entered: Entered, times: Times) {
  const problems: Problems = {};
  const name = entered.name.trim();
  const start = fromClock(times.from);
  const end = fromEndClock(times.to);
  if (!name) problems.name = "Give it a name.";
  if (!isDay(entered.day)) problems.day = "Pick a day.";
  if (start === null) problems.from = "Fill in both times.";
  else if (end === null) problems.to = "Fill in both times.";
  else if (end <= start) problems.to = "The end needs to be after the start.";
  if (Object.keys(problems).length || start === null || end === null) {
    return { problems, values: null };
  }
  const values: BlockValues = {
    name,
    day: entered.day,
    area_id: entered.areaId || null,
    plan_start: start,
    plan_end: end,
  };
  return { problems, values };
}

function BlockForm({
  labels,
  entered,
  times,
  onChange,
  save,
  remove,
  onSaved,
}: {
  labels: { name: string; from: string; to: string; save: string };
  entered: Entered;
  times: Times;
  onChange: (entered: Entered) => void;
  save: (values: BlockValues) => Promise<string | null>;
  remove?: () => Promise<string | null>;
  onSaved: () => void;
}) {
  const { areas, allAreas } = useAppData();
  const [problems, setProblems] = useState<Problems>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState<"saving" | "deleting" | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const areaField = useId();
  const timeProblem = useId();
  // A block keeps an area that was removed later, until another is chosen.
  const removed = allAreas.find(
    ({ id, archived_at }) => id === entered.areaId && archived_at !== null,
  );

  function change(next: Partial<Entered>) {
    setProblems({});
    setFailure("");
    onChange({ ...entered, ...next });
  }

  async function run(kind: "saving" | "deleting", action: () => Promise<string | null>) {
    setBusy(kind);
    setFailure("");
    const failed = await action();
    setBusy(null);
    if (failed) setFailure(failed);
    else onSaved();
  }

  function submit() {
    const { problems, values } = check(entered, times);
    setProblems(problems);
    if (values) return run("saving", () => save(values));
    const first = (["name", "day", "from", "to"] as const).find((key) => problems[key]);
    form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  const timeError = problems.from ?? problems.to;
  const timeInput = (key: "from" | "to") => ({
    name: key,
    type: "time",
    className: "hf-mono",
    value: times[key],
    "aria-invalid": problems[key] ? true : undefined,
    "aria-describedby": problems[key] ? timeProblem : undefined,
  });

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void submit();
      }}
    >
      <Field
        label={labels.name}
        name="name"
        placeholder="Type a name"
        autoComplete="off"
        maxLength={200}
        value={entered.name}
        error={problems.name}
        onChange={(event) => change({ name: event.target.value })}
      />
      <div className="hf-field">
        <label htmlFor={areaField}>Area</label>
        <select
          id={areaField}
          value={entered.areaId}
          onChange={(event) => change({ areaId: event.target.value })}
        >
          <option value="">No label</option>
          {[...areas, ...(removed ? [removed] : [])].map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <Field
        label="Day"
        name="day"
        type="date"
        value={entered.day}
        error={problems.day}
        onChange={(event) => change({ day: event.target.value })}
      />
      <div>
        <div className="hf-row">
          <Field
            label={labels.from}
            {...timeInput("from")}
            onChange={(event) => change({ times: withFrom(times, event.target.value) })}
          />
          <Field
            label={labels.to}
            {...timeInput("to")}
            onChange={(event) => change({ times: withTo(times, event.target.value) })}
          />
        </div>
        {timeError && (
          <p className={styles.problem} id={timeProblem} role="alert">
            {timeError}
          </p>
        )}
      </div>
      {failure && (
        <p className="hf-notice hf-notice-bad" role="alert">
          {failure}
        </p>
      )}
      <div className={`hf-row ${styles.actions}`}>
        {remove && (
          <button
            type="button"
            className="hf-btn hf-btn-form"
            disabled={busy !== null}
            onClick={() => run("deleting", remove)}
          >
            {busy === "deleting" ? "Deleting" : "Delete block"}
          </button>
        )}
        <button className="hf-btn hf-btn-main hf-btn-form" disabled={busy !== null}>
          {busy === "saving" ? "Saving" : labels.save}
        </button>
      </div>
    </form>
  );
}

export type NewBlock = { day: Day; time?: Span };

export function AddBlockDialog({
  start,
  onClose,
}: {
  start: NewBlock;
  onClose: () => void;
}) {
  const { profile } = useAppData();
  const { addBlock } = useBlocks();
  const now = useNow();
  // Made once, so trying again after a lost answer cannot add it twice.
  const [id] = useState(() => crypto.randomUUID());
  const [entered, setEntered] = useState<Entered>({
    name: "",
    areaId: "",
    day: start.day,
    times: start.time ? timesOf(start.time) : null,
  });
  const day = isDay(entered.day) ? entered.day : start.day;
  const { blocks } = useDay(day);

  // Until the person picks a time, suggest the next free hour of that day.
  const nextHalfHour = (Math.floor((now.getHours() * 60 + now.getMinutes()) / 30) + 1) * 30;
  const suggested = freeHour(
    day === dayOf(now) ? Math.max(nextHalfHour, profile.day_start) : profile.day_start,
    blocks.map(({ plan_start, plan_end }) => ({ start: plan_start, end: plan_end })),
  );

  return (
    <Dialog title="Add to your day" onClose={onClose}>
      <BlockForm
        labels={{ name: "What", from: "From", to: "To", save: "Add block" }}
        entered={entered}
        times={entered.times ?? timesOf(suggested)}
        onChange={setEntered}
        save={(values) => addBlock(id, values)}
        onSaved={onClose}
      />
    </Dialog>
  );
}

export function BlockDetailsDialog({
  block,
  onClose,
}: {
  block: Block;
  onClose: () => void;
}) {
  const { changeBlock, deleteBlock } = useBlocks();
  const [entered, setEntered] = useState<Entered>({
    name: block.name,
    areaId: block.area_id ?? "",
    day: block.day,
    times: null,
  });
  return (
    <Dialog title="Block details" onClose={onClose}>
      <BlockForm
        labels={{ name: "Name", from: "Planned from", to: "to", save: "Save changes" }}
        entered={entered}
        times={entered.times ?? timesOf({ start: block.plan_start, end: block.plan_end })}
        onChange={setEntered}
        save={(values) => changeBlock(block, values)}
        remove={() => deleteBlock(block)}
        onSaved={onClose}
      />
    </Dialog>
  );
}
