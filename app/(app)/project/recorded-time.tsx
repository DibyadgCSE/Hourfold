"use client";

import { useState } from "react";
import { shortDay, type Day } from "@/lib/dates";
import { startOf, wallClock } from "@/lib/moments";
import type { Session } from "@/lib/projects";
import { duration, toClock } from "@/lib/time";
import styles from "./project.module.css";

const FEW = 4;
const PAGE = 50;

/** Every stretch of time on the project, the newest first. */
export function RecordedTime({ sessions, today }: { sessions: Session[]; today: Day }) {
  const [shown, setShown] = useState(FEW);
  return (
    <section>
      <div className={styles.sideHead}>
        <h2 className="hf-h2">Recorded time</h2>
        {sessions.length > FEW && (
          <button
            type="button"
            className="hf-btn hf-btn-link"
            onClick={() => setShown(shown > FEW ? FEW : PAGE)}
          >
            {shown > FEW ? "Show less" : "See all"}
          </button>
        )}
      </div>
      {!sessions.length && (
        <p className="hf-small">Time you record on this project shows up here</p>
      )}
      {sessions.slice(0, shown).map(({ block, recording, minutes }) => {
        const zone = recording.time_zone;
        const start = wallClock(startOf(recording), zone);
        const end = recording.ended_at && wallClock(Date.parse(recording.ended_at), zone);
        return (
          <div className="hf-item" key={recording.id}>
            <div className="hf-grow">
              <div className={`hf-strong ${styles.wrap}`}>{block.name}</div>
              <div className="hf-small">
                {start.day === today ? "Today" : shortDay(start.day)},{" "}
                <span className="hf-mono">
                  {toClock(start.minute)}–{end ? toClock(end.minute) : "now"}
                </span>
              </div>
            </div>
            <span className={`hf-mono ${styles.length}`}>
              {duration(Math.round(minutes))}
            </span>
          </div>
        );
      })}
      {shown > FEW && sessions.length > shown && (
        <button
          type="button"
          className="hf-btn hf-btn-link"
          onClick={() => setShown(shown + PAGE)}
        >
          Show more
        </button>
      )}
    </section>
  );
}
