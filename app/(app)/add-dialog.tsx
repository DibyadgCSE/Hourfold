"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { now } from "@/lib/clock";
import { dayWord, isDay, type Day } from "@/lib/dates";
import { freeHour, type Span } from "@/lib/day-plan";
import { deviceTimeZone, momentsBetween } from "@/lib/moments";
import { duration, toClock } from "@/lib/time";
import { useAppData } from "./app-data";
import { useDay, useDayStore } from "./day-store";
import {
  AreaField,
  END_FIRST,
  FormButtons,
  FormFailure,
  NOT_YET,
  readPlan,
  readTimes,
  TimeRow,
  timesOf,
  useFormState,
  type TimeProblem,
  type Times,
} from "./form-fields";
import { newRecording, useRecording } from "./use-recording";

export type AddMode = "plan" | "now" | "did";
const modes: { mode: AddMode; label: string; save: string }[] = [
  { mode: "plan", label: "Plan ahead", save: "Add block" },
  { mode: "now", label: "Start now", save: "Start recording" },
  { mode: "did", label: "Already did", save: "Save" },
];

type Problems = { name: string; day: string; time: TimeProblem };

export function AddDialog({
  start,
  onClose,
}: {
  start: { day: Day; mode?: AddMode; time?: Span };
  onClose: () => void;
}) {
  const router = useRouter();
  const path = usePathname();
  const { profile } = useAppData();
  const { save, saveForm } = useDayStore();
  const recording = useRecording();
  // Made once, so trying again after a lost answer cannot add it twice.
  const [id] = useState(() => crypto.randomUUID());
  const [recordingId] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState(start.mode ?? "plan");
  const [name, setName] = useState("");
  const [areaId, setAreaId] = useState("");
  const [dayField, setDayField] = useState<string>(start.day);
  // Null until the person picks a time. Until then the form suggests one.
  const [picked, setPicked] = useState<Times | null>(
    start.time ? timesOf(start.time) : null,
  );
  const { form, problems, failure, busy, calm, refuse, run } =
    useFormState<Problems>(onClose);

  const day = isDay(dayField) ? dayField : start.day;
  const { entries, dayNow } = useDay(day);
  const { today, minute } = dayNow;

  function suggested(): Span {
    if (mode === "did") {
      const end = day === today ? Math.max(1, minute) : profile.day_start + 30;
      return { start: Math.max(0, end - 30), end };
    }
    const nextHalfHour = (Math.floor(minute / 30) + 1) * 30;
    return freeHour(
      day === today ? Math.max(nextHalfHour, profile.day_start) : profile.day_start,
      entries.flatMap(({ plan }) => (plan ? [plan] : [])),
    );
  }
  const times = picked ?? timesOf(suggested());

  function choose(next: AddMode) {
    calm();
    setMode(next);
    // A time that fits a plan rarely fits what was already done.
    if (next !== mode) setPicked(null);
  }

  /** On Today, go to the day that it was added to. */
  function showDay() {
    if (path === "/today") {
      router.push(day === today ? "/today" : `/today?day=${day}`, { scroll: false });
    }
  }

  function submit() {
    const found: Partial<Problems> = {};
    const typed = name.trim();
    if (!typed) found.name = "Give it a name.";
    const block = { id, name: typed, area_id: areaId || null };

    if (mode === "now") {
      if (found.name) return refuse(found);
      const start = () =>
        recording.starting({ ...block, day: today, ...noPlan }, typed, recordingId);
      if (recording.isFromEarlierDay) {
        return recording.afterOldTimer(() => void save(start()));
      }
      return run("main", () => saveForm(start()));
    }

    if (!isDay(dayField)) found.day = "Pick a day.";

    if (mode === "plan") {
      const plan = readPlan(times);
      if (plan.problem) found.time = plan.problem;
      if (plan.problem || Object.keys(found).length) return refuse(found);
      return run("main", async () => {
        const failed = await saveForm({
          changes: {
            blocks: [{ ...block, day, plan_start: plan.start, plan_end: plan.end }],
          },
          saved: `${typed} planned for ${dayWord(day, today)} at ${toClock(plan.start)}`,
          undone: `${typed} removed again`,
        });
        if (!failed) showDay();
        return failed;
      });
    }

    const did = readTimes(times);
    const moments = did.problem
      ? null
      : momentsBetween(day, did.start, did.end, deviceTimeZone());
    if (did.problem) found.time = did.problem;
    else if (!moments) found.time = { at: "to", words: END_FIRST };
    else if (moments.end > now()) found.time = { at: "to", words: NOT_YET };
    if (!moments || Object.keys(found).length) return refuse(found);
    return run("main", async () => {
      const passed = duration(Math.round((moments.end - moments.start) / 60_000));
      const failed = await saveForm({
        changes: {
          blocks: [{ ...block, day, ...noPlan }],
          recordings: [{ ...newRecording(id, moments), id: recordingId }],
        },
        saved: `Recorded ${passed} on ${typed}`,
        undone: `${typed} removed again`,
      });
      if (!failed) showDay();
      return failed;
    });
  }

  const isSwitching = mode === "now" && recording.running !== null;

  return (
    <Dialog title={isSwitching ? "Switch to" : "Add to your day"} onClose={onClose}>
      <form
        ref={form}
        noValidate
        onChange={calm}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="hf-seg" role="group" aria-label="When">
          {modes.map((option) => (
            <button
              key={option.mode}
              type="button"
              aria-pressed={mode === option.mode}
              onClick={() => choose(option.mode)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Field
          label="What"
          placeholder="Type a name"
          autoComplete="off"
          maxLength={200}
          value={name}
          error={problems.name}
          onChange={({ target }) => setName(target.value)}
        />
        <AreaField areaId={areaId} onChange={setAreaId} />
        {mode !== "now" && (
          <>
            <Field
              label="Day"
              type="date"
              max={mode === "did" ? today : undefined}
              value={dayField}
              error={problems.day}
              onChange={({ target }) => setDayField(target.value)}
            />
            <TimeRow times={times} onChange={setPicked} problem={problems.time} />
          </>
        )}
        <FormFailure>{failure}</FormFailure>
        <FormButtons
          busy={busy}
          label={modes.find((option) => option.mode === mode)!.save}
          busyLabel={mode === "now" ? "Starting" : "Saving"}
        />
      </form>
    </Dialog>
  );
}

const noPlan = { plan_start: null, plan_end: null };
