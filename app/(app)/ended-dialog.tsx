"use client";

import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { now } from "@/lib/clock";
import { nextTime, startOf, wallClock, type Moment } from "@/lib/moments";
import { duration, fromClock, toClock, toField } from "@/lib/time";
import { useAppData } from "./app-data";
import { useDayStore, useRunning } from "./day-store";
import { FormButtons, FormFailure, useFormState } from "./form-fields";
import { sinceWords } from "./recording-panels";

/** A timer from an earlier day was probably forgotten, so ask when it ended. */
export function EndedDialog({
  then,
  onClose,
}: {
  then?: () => void;
  onClose: () => void;
}) {
  const { profile } = useAppData();
  const { saveForm } = useDayStore();
  // Kept, because it is not running any more once this is saved.
  const [running] = useState(useRunning());
  const { form, problems, failure, busy, calm, refuse, run } = useFormState<{
    time: string;
  }>(() => {
    onClose();
    then?.();
  });
  const zone = running?.recording.time_zone ?? "UTC";
  const [time, setTime] = useState(() => {
    if (!running) return "";
    // Most likely by the end of that day, or an hour later when it was late.
    const { minute } = wallClock(startOf(running.recording), zone);
    return toField(minute < profile.day_end ? profile.day_end : minute + 60);
  });
  if (!running) return null;
  const { recording, block } = running;

  const endAt = (end: Moment, label: string) =>
    run(label, () =>
      saveForm({
        changes: {
          recordings: [{ id: recording.id, ended_at: new Date(end).toISOString() }],
        },
        saved: `${block.name} ended at ${toClock(wallClock(end, zone).minute)}, after ${duration(
          Math.round((end - startOf(recording)) / 60_000),
        )}`,
        undone: `Recording ${block.name} again`,
      }),
    );

  function submit() {
    const minute = fromClock(time);
    if (minute === null) return refuse({ time: "Fill in when it ended." });
    const end = nextTime(startOf(recording), minute, zone);
    if (end > now()) return refuse({ time: "That time has not happened yet." });
    return endAt(end, "main");
  }

  return (
    <Dialog title="When did you stop?" onClose={onClose}>
      <p>
        {block.name} has been recording {sinceWords(recording)}.
      </p>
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
          label="Ended at"
          type="time"
          className="hf-mono"
          value={time}
          error={problems.time}
          onChange={({ target }) => setTime(target.value)}
        />
        <FormFailure>{failure}</FormFailure>
        <FormButtons busy={busy} label="Save">
          <button
            type="button"
            className="hf-btn hf-btn-form"
            disabled={busy !== null}
            onClick={() => void endAt(now(), "now")}
          >
            {busy === "now" ? "Saving" : "I stopped just now"}
          </button>
        </FormButtons>
      </form>
    </Dialog>
  );
}
