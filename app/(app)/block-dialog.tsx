"use client";

import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { now } from "@/lib/clock";
import { addDays, daysBetween, isDay, type Day } from "@/lib/dates";
import type { BlockRow, Changes, RecordingRow } from "@/lib/day-rows";
import { isUnanswered, planOn, type Entry } from "@/lib/day-view";
import { deviceTimeZone, momentAt, momentsBetween, wallClock } from "@/lib/moments";
import { taskOf } from "@/lib/projects";
import { fromClock, MINUTES_IN_DAY, toEndField, toField } from "@/lib/time";
import { useDay, useDayStore } from "./day-store";
import {
  END_FIRST,
  FormButtons,
  FormFailure,
  LabelField,
  notYet,
  readPlan,
  readTimes,
  TimeRow,
  timesOf,
  useFormState,
  type Label,
  type TimeProblem,
  type Times,
} from "./form-fields";
import styles from "./form-fields.module.css";
import { newRecording, useRecording } from "./use-recording";

/** One recorded stretch in the form. */
type Stretch = {
  id: string;
  /** Null when it is new. */
  recording: RecordingRow | null;
  times: Times;
  isRunning: boolean;
};

type Problems = {
  name: string;
  day: string;
  plan: TimeProblem;
  stretches: Record<string, TimeProblem>;
  form: string;
};

function stretchOf(recording: RecordingRow): Stretch {
  const zone = recording.time_zone;
  const { minute: start } = wallClock(Date.parse(recording.started_at), zone);
  const end = recording.ended_at
    ? wallClock(Date.parse(recording.ended_at), zone).minute
    : start;
  return {
    id: recording.id,
    recording,
    isRunning: recording.ended_at === null,
    times: {
      from: toField(start),
      to: toEndField(end),
      length: end > start ? end - start : end + 1440 - start,
    },
  };
}

const newStretch = (start: number, end: number): Stretch => ({
  id: crypto.randomUUID(),
  recording: null,
  isRunning: false,
  times: timesOf({ start, end }),
});

export function BlockDialog({
  blockId,
  onClose,
}: {
  blockId: string;
  onClose: () => void;
}) {
  const { rows } = useDayStore();
  const day = rows.blocks[blockId]?.day;
  // What it was when it was opened, so the form only sends what was changed.
  const { entries, dayNow } = useDay(day ?? dayNowFallback);
  const [entry] = useState(() => entries.find(({ block }) => block.id === blockId));
  if (!entry) return null;
  return (
    <BlockForm
      entry={entry}
      asks={isUnanswered(entry, dayNow)}
      today={dayNow.today}
      minute={dayNow.minute}
      onClose={onClose}
    />
  );
}
const dayNowFallback: Day = "1970-01-01";

function BlockForm({
  entry,
  asks,
  today,
  minute,
  onClose,
}: {
  entry: Entry;
  asks: boolean;
  today: Day;
  minute: number;
  onClose: () => void;
}) {
  const { block, wholePlan: plan, recordings, isRunning } = entry;
  const { rows, saveForm } = useDayStore();
  const { startBlock } = useRecording();
  const [name, setName] = useState(block.name);
  const [label, setLabel] = useState<Label>({
    project_id: block.project_id,
    area_id: block.area_id,
  });
  const task = taskOf(rows, block);
  // The task belongs to its project, so it goes when another label is chosen.
  const keepsTask = task !== null && label.project_id === task.project_id;
  const [isDone, setIsDone] = useState(Boolean(task?.done_at));
  const [dayField, setDayField] = useState<string>(block.day);
  const [planTimes, setPlanTimes] = useState(plan && timesOf(plan));
  const [stretches, setStretches] = useState(() =>
    // A plan that is over most likely went as planned, so start from that.
    asks && plan ? [newStretch(plan.start, plan.end)] : recordings.map(stretchOf),
  );
  const { form, problems, failure, busy, calm, refuse, run } =
    useFormState<Problems>(onClose);

  const canRecord = isDay(dayField) && dayField <= today;
  const canStart = block.day === today || planOn(today, block) !== null;

  function addStretch() {
    calm();
    const last = stretches.at(-1);
    const after = last && !last.isRunning ? readTimes(last.times) : null;
    const start =
      after && !after.problem ? after.end : (plan?.start ?? Math.max(0, minute - 30));
    const from = Math.min(start, 1410);
    setStretches([...stretches, newStretch(from, from + 30)]);
  }

  function submit() {
    const found: Partial<Problems> = {};
    const wrong: Problems["stretches"] = {};
    const typed = name.trim();
    if (!typed) found.name = "Give it a name.";
    if (!isDay(dayField)) found.day = "Pick a day.";
    const day = dayField;
    const values: Partial<BlockRow> = {
      name: typed,
      ...label,
      task_id: keepsTask ? block.task_id : null,
      day,
    };

    if (planTimes) {
      const read = readPlan(planTimes);
      if (read.problem) found.plan = read.problem;
      else Object.assign(values, { plan_start: read.start, plan_end: read.end });
    } else if (!stretches.length) {
      found.form = "Keep at least one time, or delete the block.";
    }
    if (isRunning && day !== block.day) {
      found.day = "Stop recording before you move this block.";
    }

    const changed: NonNullable<Changes["recordings"]> = [];
    if (isDay(day)) {
      for (const stretch of stretches) {
        const result = readStretch(
          stretch,
          dayOfStretch(stretch, day, block.day, planTimes),
          day !== block.day,
        );
        if ("at" in result) wrong[stretch.id] = result;
        else if (stretch.recording) {
          if (Object.keys(result).length) changed.push({ id: stretch.id, ...result });
        } else {
          changed.push({
            ...newRecording(block.id, { start: 0, end: 0 }),
            ...result,
            id: stretch.id,
          });
        }
      }
    }
    if (Object.keys(wrong).length) found.stretches = wrong;
    if (Object.keys(found).length) return refuse(found);

    const kept = new Set(stretches.map(({ id }) => id));
    const deleted_at = new Date(now()).toISOString();
    for (const { id } of recordings) if (!kept.has(id)) changed.push({ id, deleted_at });
    if (stretches.length && block.skipped) values.skipped = false;

    // Only what changed is sent, so a change to another part of the block on
    // another device is kept.
    const columns = Object.entries(values).filter(
      ([column, value]) => block[column as keyof BlockRow] !== value,
    );
    const tasks =
      keepsTask && isDone !== Boolean(task.done_at)
        ? [{ id: task.id, done_at: isDone ? new Date(now()).toISOString() : null }]
        : [];
    if (!columns.length && !changed.length && !tasks.length) return onClose();
    return run("main", () =>
      saveForm({
        changes: {
          // Always there, so it is noticed when the block was deleted.
          blocks: [{ id: block.id, ...Object.fromEntries(columns) }],
          recordings: changed,
          tasks,
        },
        saved: "Changes saved",
        undone: "Changed back",
      }),
    );
  }

  const remove = () =>
    run("delete", () => {
      const deleted_at = new Date(now()).toISOString();
      return saveForm({
        changes: {
          blocks: [{ id: block.id, deleted_at }],
          recordings: recordings.map(({ id }) => ({ id, deleted_at })),
        },
        saved: `${block.name} deleted`,
        undone: `${block.name} is back`,
      });
    });

  return (
    <Dialog title="Block details" onClose={onClose}>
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
        <LabelField label={label} onChange={setLabel} />
        <Field
          label="Day"
          type="date"
          max={stretches.length ? today : undefined}
          value={dayField}
          error={problems.day}
          onChange={({ target }) => setDayField(target.value)}
        />
        {planTimes && (
          <TimeRow
            labels={{ from: "Planned from", to: "to" }}
            times={planTimes}
            day={isDay(dayField) ? dayField : null}
            onChange={setPlanTimes}
            problem={problems.plan}
          />
        )}
        {stretches.map((stretch, i) => (
          <TimeRow
            key={stretch.id}
            labels={{ from: "Did from", to: "to" }}
            times={stretch.times}
            day={
              isDay(dayField)
                ? dayOfStretch(stretch, dayField, block.day, planTimes)
                : null
            }
            formDay={isDay(dayField) ? dayField : null}
            isRunning={stretch.isRunning}
            problem={problems.stretches?.[stretch.id]}
            onChange={(times) =>
              setStretches(
                stretches.map((other) =>
                  other.id === stretch.id ? { ...other, times } : other,
                ),
              )
            }
          >
            {(stretches.length > 1 || !recordings.length) && (
              <button
                type="button"
                className={`hf-btn hf-btn-link ${styles.remove}`}
                aria-label={`Remove time ${i + 1}, from ${stretch.times.from}`}
                onClick={() => {
                  calm();
                  setStretches(stretches.filter(({ id }) => id !== stretch.id));
                  form.current?.querySelector<HTMLElement>("[data-add]")?.focus();
                }}
              >
                Remove
              </button>
            )}
          </TimeRow>
        ))}
        {(canRecord || canStart) && (
          <div className={styles.more}>
            {canRecord && (
              <button
                type="button"
                className="hf-btn hf-btn-link"
                data-add
                onClick={addStretch}
              >
                {stretches.length ? "Add another stretch" : "Add the time I did it"}
              </button>
            )}
            {!isRunning && canStart && (
              <button
                type="button"
                className={`hf-btn ${styles.start}`}
                disabled={busy !== null}
                onClick={() => {
                  onClose();
                  startBlock(block);
                }}
              >
                Start now
              </button>
            )}
          </div>
        )}
        {keepsTask && (
          <label className="hf-check">
            <input
              type="checkbox"
              checked={isDone}
              onChange={({ target }) => setIsDone(target.checked)}
            />
            Mark the task as done
          </label>
        )}
        {problems.form && (
          <p className={styles.problem} role="alert">
            {problems.form}
          </p>
        )}
        <FormFailure>{failure}</FormFailure>
        <FormButtons busy={busy} label="Save changes">
          <button
            type="button"
            className="hf-btn hf-btn-form"
            disabled={busy !== null}
            onClick={() => void remove()}
          >
            {busy === "delete" ? "Deleting" : "Delete block"}
          </button>
        </FormButtons>
      </form>
    </Dialog>
  );
}

/**
 * The day a stretch started. One that was recorded keeps its distance to the
 * block's day. A new one can be in the part of the plan after midnight.
 */
function dayOfStretch(
  { recording, times }: Stretch,
  day: Day,
  blockDay: Day,
  planTimes: Times | null,
): Day {
  if (recording) {
    const started = wallClock(Date.parse(recording.started_at), recording.time_zone).day;
    return addDays(day, daysBetween(blockDay, started));
  }
  const plan = planTimes && readPlan(planTimes);
  const start = fromClock(times.from);
  if (!plan || plan.problem || start === null) return day;
  return start < plan.start && start <= plan.end - MINUTES_IN_DAY ? addDays(day, 1) : day;
}

/** The columns to change for one stretch, or what is wrong with its times. */
function readStretch(
  { recording, times, isRunning }: Stretch,
  day: Day,
  isMoved: boolean,
): Partial<RecordingRow> | TimeProblem {
  const zone = recording?.time_zone ?? deviceTimeZone();
  const before = recording && stretchOf(recording).times;
  // Fields have no seconds, so a time that was not touched keeps its own.
  const isSame = (at: "from" | "to") => !isMoved && before?.[at] === times[at];

  if (isRunning) {
    const start = fromClock(times.from);
    if (start === null) return { at: "from", words: "Fill in when it started, such as 09:30." };
    if (isSame("from")) return {};
    const moment = momentAt(day, start, zone);
    if (moment > now()) {
      return { at: "from", words: "The start needs to be before now." };
    }
    return { started_at: new Date(moment).toISOString() };
  }

  const read = readTimes(times);
  if (read.problem) return read.problem;
  if (isSame("from") && isSame("to")) return {};
  const moments = momentsBetween(day, read.start, read.end, zone);
  if (!moments) return { at: "to", words: END_FIRST };
  if (moments.end > now()) return { at: "to", words: notYet(moments.end, zone) };
  return {
    ...(isSame("from") ? {} : { started_at: new Date(moments.start).toISOString() }),
    ...(isSame("to") ? {} : { ended_at: new Date(moments.end).toISOString() }),
  };
}
