"use client";

import { now } from "@/lib/clock";
import { dayOf, type Day } from "@/lib/dates";
import type { BlockRow, Changes, RecordingRow } from "@/lib/day-rows";
import { planOf } from "@/lib/day-view";
import {
  deviceTimeZone,
  endOf,
  momentAt,
  startOf,
  wallClock,
  type Moment,
} from "@/lib/moments";
import { duration } from "@/lib/time";
import { useDayStore, useRunning } from "./day-store";
import { useDialogs } from "./dialogs";

/** A finished recording, ready to be saved. */
export function newRecording(
  blockId: string,
  { start, end }: { start: Moment; end: Moment | null },
  timeZone = deviceTimeZone(),
) {
  return {
    id: crypto.randomUUID(),
    block_id: blockId,
    started_at: new Date(start).toISOString(),
    ended_at: end === null ? null : new Date(end).toISOString(),
    time_zone: timeZone,
  };
}

export const minutesOf = (recording: RecordingRow, moment: Moment) =>
  (endOf(recording, moment) - startOf(recording)) / 60_000;

/** The timer, and the quick answers on a plan that is over. */
export function useRecording() {
  const { save, stop } = useDayStore();
  const running = useRunning();
  const openDialog = useDialogs();
  const startedOn = running && wallClock(startOf(running.recording), running.recording.time_zone).day;
  const isFromEarlierDay = startedOn !== null && startedOn < dayOf(new Date(now()));

  /** A timer from an earlier day first needs its real end. */
  function afterOldTimer(action: () => void) {
    if (isFromEarlierDay) openDialog({ kind: "ended", then: action });
    else action();
  }

  /** What to save so that this block, new or not, is recording from now. */
  function starting(
    block: NonNullable<Changes["blocks"]>[number],
    name: string,
    recordingId: string = crypto.randomUUID(),
  ) {
    const moment = now();
    const recording = newRecording(block.id, { start: moment, end: null });
    return {
      changes: {
        blocks: [block],
        recordings: [{ ...recording, id: recordingId }],
        stopRunningAt: recording.started_at,
      },
      saved: `Recording ${name}`,
      undone: `${name} is not recorded any more`,
    };
  }

  return {
    running,
    isFromEarlierDay,
    startedOn,
    afterOldTimer,

    starting,

    startBlock: (block: BlockRow) =>
      afterOldTimer(() => {
        void save(starting({ id: block.id, skipped: false }, block.name));
      }),

    stopRunning: () => {
      if (!running) return;
      if (isFromEarlierDay) return openDialog({ kind: "ended" });
      const { recording, block } = running;
      const passed = duration(Math.floor(minutesOf(recording, now())));
      void stop(recording, block.name, `Stopped ${block.name} at ${passed}`);
    },

    didAsPlanned: (block: BlockRow) => {
      const plan = planOf(block);
      if (!plan) return;
      const zone = deviceTimeZone();
      void save({
        changes: {
          blocks: [{ id: block.id, skipped: false }],
          recordings: [
            newRecording(block.id, {
              start: momentAt(block.day as Day, plan.start, zone),
              end: momentAt(block.day as Day, plan.end, zone),
            }),
          ],
        },
        saved: `Recorded ${duration(plan.end - plan.start)} on ${block.name}`,
        undone: `${block.name} is not recorded any more`,
      });
    },

    skip: (block: BlockRow) =>
      void save({
        changes: { blocks: [{ id: block.id, skipped: true }] },
        saved: `${block.name} marked as skipped`,
        undone: `${block.name} is not skipped any more`,
      }),
  };
}
