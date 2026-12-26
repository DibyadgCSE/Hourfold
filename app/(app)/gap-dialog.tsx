"use client";

import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { now } from "@/lib/clock";
import type { Day } from "@/lib/dates";
import type { Span } from "@/lib/day-plan";
import { deviceTimeZone, momentsBetween } from "@/lib/moments";
import { duration } from "@/lib/time";
import { useDayStore } from "./day-store";
import {
  END_FIRST,
  FormButtons,
  FormFailure,
  LabelField,
  noLabel,
  notYet,
  readTimes,
  TimeRow,
  timesOf,
  useFormState,
  type TimeProblem,
} from "./form-fields";
import { newRecording } from "./use-recording";

type Problems = { name: string; time: TimeProblem };

/** For time that nothing explains: say what it was, or leave it blank. */
export function GapDialog({
  day,
  time,
  onClose,
}: {
  day: Day;
  time: Span;
  onClose: () => void;
}) {
  const { saveForm } = useDayStore();
  const [ids] = useState(() => ({
    block: crypto.randomUUID(),
    recording: crypto.randomUUID(),
    blank: crypto.randomUUID(),
  }));
  const [times, setTimes] = useState(() => timesOf(time));
  const [name, setName] = useState("");
  const [label, setLabel] = useState(noLabel);
  const { form, problems, failure, busy, calm, refuse, run } =
    useFormState<Problems>(onClose);

  function submit() {
    const found: Partial<Problems> = {};
    const typed = name.trim();
    if (!typed) found.name = "Give it a name, or leave it blank.";
    const span = readTimes(times);
    const moments = span.problem
      ? null
      : momentsBetween(day, span.start, span.end, deviceTimeZone());
    if (span.problem) found.time = span.problem;
    else if (!moments) found.time = { at: "to", words: END_FIRST };
    else if (moments.end > now()) {
      found.time = { at: "to", words: notYet(moments.end, deviceTimeZone()) };
    }
    if (!moments || Object.keys(found).length) return refuse(found);
    return run("main", () =>
      saveForm({
        changes: {
          blocks: [
            {
              id: ids.block,
              day,
              name: typed,
              ...label,
              plan_start: null,
              plan_end: null,
            },
          ],
          recordings: [{ ...newRecording(ids.block, moments), id: ids.recording }],
        },
        saved: `Recorded ${duration(Math.round((moments.end - moments.start) / 60_000))} on ${typed}`,
        undone: `${typed} removed again`,
      }),
    );
  }

  function leaveBlank() {
    const span = readTimes(times);
    if (span.problem) return refuse({ time: span.problem });
    if (span.end <= span.start) {
      const words = "Time that is left blank needs to end on the same day.";
      return refuse({ time: { at: "to", words } });
    }
    return run("blank", () =>
      saveForm({
        changes: {
          blank_times: [
            { id: ids.blank, day, from_minute: span.start, to_minute: span.end },
          ],
        },
        saved: "Left blank",
        undone: "Not left blank any more",
      }),
    );
  }

  return (
    <Dialog title="What were you doing?" onClose={onClose}>
      <form
        ref={form}
        noValidate
        onChange={calm}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TimeRow times={times} day={day} onChange={setTimes} problem={problems.time} />
        <Field
          label="What"
          placeholder="Type a name"
          autoComplete="off"
          maxLength={200}
          value={name}
          error={problems.name}
          onChange={({ target }) => setName(target.value)}
        />
        <LabelField label={label} onChange={setLabel} />
        <FormFailure>{failure}</FormFailure>
        <FormButtons busy={busy} label="Save">
          <button
            type="button"
            className="hf-btn hf-btn-form"
            disabled={busy !== null}
            onClick={() => void leaveBlank()}
          >
            {busy === "blank" ? "Saving" : "Leave blank"}
          </button>
        </FormButtons>
      </form>
    </Dialog>
  );
}
