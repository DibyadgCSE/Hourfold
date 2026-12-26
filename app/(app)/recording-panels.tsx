"use client";

import { useNowInSeconds } from "@/components/use-now";
import { dayOf, dayWord } from "@/lib/dates";
import { now } from "@/lib/clock";
import type { RecordingRow } from "@/lib/day-rows";
import { planOf, planOn } from "@/lib/day-view";
import { startOf, stopwatch, wallClock } from "@/lib/moments";
import { toClock, toEndField } from "@/lib/time";
import { useDialogs } from "./dialogs";
import styles from "./recording-panels.module.css";
import { useLabel } from "./use-label";
import { useRecording } from "./use-recording";

/** "since 13:30", or "since Mon 21 Dec, 23:30" for an earlier day. */
export function sinceWords(recording: RecordingRow) {
  const { day, minute } = wallClock(startOf(recording), recording.time_zone);
  const today = dayOf(new Date(now()));
  return `since ${day === today ? "" : `${dayWord(day, today)}, `}${toClock(minute)}`;
}

/** Ticks on its own, so nothing around it is drawn again every second. */
function Stopwatch({ recording }: { recording: RecordingRow }) {
  return stopwatch(useNowInSeconds() - startOf(recording));
}

function useSwitch() {
  const openDialog = useDialogs();
  const { afterOldTimer } = useRecording();
  return () =>
    afterOldTimer(() =>
      openDialog({ kind: "add", mode: "now", day: dayOf(new Date(now())) }),
    );
}

/** The running timer on PC. */
export function RecordingPanel({ isLarge = false }: { isLarge?: boolean }) {
  const labelOf = useLabel();
  const { running, startedOn, isFromEarlierDay, stopRunning } = useRecording();
  const switchTo = useSwitch();

  if (!running) {
    if (!isLarge) return null;
    return (
      <section className={`hf-panel ${styles.idle}`} aria-label="Recording">
        <div>
          <h2 className="hf-h2">Nothing recording</h2>
          <p className="hf-small">Start a planned block, or record something new.</p>
        </div>
        <button type="button" className="hf-btn hf-btn-main" onClick={switchTo}>
          Start recording
        </button>
      </section>
    );
  }
  const { recording, block } = running;
  const about = [
    labelOf(block),
    isFromEarlierDay
      ? sinceWords(recording)
      : startedOn !== null &&
        planOn(startedOn, block) !== null &&
        `planned until ${toEndField(planOf(block)!.end)}`,
  ].filter(Boolean);
  return (
    <section
      className={`hf-rec hf-on-blue ${isLarge ? "" : styles.small}`}
      aria-label="Recording now"
    >
      <div>
        <div className="hf-mono hf-timer">
          <Stopwatch recording={recording} />
        </div>
        <div className={styles.name}>{block.name}</div>
        {about.length > 0 && <div className="hf-small">{about.join(", ")}</div>}
      </div>
      <div className="hf-row">
        <button type="button" className="hf-btn" onClick={stopRunning}>
          Stop
        </button>
        <button type="button" className="hf-btn hf-btn-ghost" onClick={switchTo}>
          Switch
        </button>
      </div>
    </section>
  );
}

/** The same on phone, above the tabs. */
export function RecordingBar() {
  const { running, stopRunning } = useRecording();
  const switchTo = useSwitch();
  if (!running) return null;
  const { recording, block } = running;
  return (
    <section
      className={`hf-recbar hf-on-blue ${styles.bar}`}
      aria-label="Recording now, phone"
    >
      <div>
        <div className={`hf-strong ${styles.cut}`}>{block.name}</div>
        <span className="hf-mono hf-small">
          <Stopwatch recording={recording} /> {sinceWords(recording)}
        </span>
      </div>
      <button type="button" className="hf-btn hf-btn-ghost" onClick={switchTo}>
        Switch
      </button>
      <button type="button" className="hf-btn" onClick={stopRunning}>
        Stop
      </button>
    </section>
  );
}
