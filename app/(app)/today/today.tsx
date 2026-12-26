"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/icon";
import { addDays, isDay, longDay, shortDay, type Day } from "@/lib/dates";
import { gapsOn, plansAhead } from "@/lib/day-view";
import { progressOf } from "@/lib/progress";
import { duration } from "@/lib/time";
import { useDay, useDayNow } from "../day-store";
import { useDialogs } from "../dialogs";
import { Loading, PartFailed } from "../loading-states";
import { RecordingPanel } from "../recording-panels";
import { useRecording } from "../use-recording";
import { DayStrip } from "./day-strip";
import { TasksToPlan } from "./tasks-to-plan";
import { Timeline } from "./timeline";
import { ToFillIn } from "./to-fill-in";
import styles from "./today.module.css";

export function Today() {
  const { today } = useDayNow();
  const wanted = useSearchParams().get("day");
  const day = isDay(wanted) ? wanted : today;
  const isToday = day === today;
  const { status, entries, blanks, dayNow, retry } = useDay(day);
  const openDialog = useDialogs();
  const { running, afterOldTimer } = useRecording();

  const progress = progressOf(entries);
  const unplanned = Math.round(
    entries
      .filter(({ block }) => block.plan_start === null)
      .reduce((sum, { parts }) => sum + parts.reduce((n, p) => n + p.minutes, 0), 0),
  );
  const summary = [
    progress.blocks > 0 &&
      `${progress.finished} of ${progress.blocks} ${progress.blocks === 1 ? "block" : "blocks"} done`,
    unplanned > 0 && `${duration(unplanned)} unplanned`,
  ].filter(Boolean);
  const gaps = gapsOn(day, entries, blanks, dayNow);
  const isLoaded = status === "loaded";
  const top = useRef<HTMLDivElement>(null);
  useOpening(isLoaded ? day : null, top);

  const linkTo = (other: Day) => (other === today ? "/today" : `/today?day=${other}`);

  return (
    <>
      <div ref={top} className={styles.top} data-day-top data-today={isToday || undefined}>
        <header className="hf-row">
          <div className={styles.title} aria-live="polite">
            <h1 className="page-title" tabIndex={-1}>
              <span className={styles.onPc}>{longDay(day)}</span>
              <span className={styles.onPhone}>{shortDay(day)}</span>
            </h1>
            {isLoaded && (
              <p className="hf-small">
                {summary.length ? summary.join(", ") : "Nothing planned yet"}
              </p>
            )}
          </div>
          {!isToday && (
            <Link className="hf-btn" href="/today" scroll={false}>
              Today
            </Link>
          )}
          <Link
            className="hf-btn hf-btn-icon"
            href={linkTo(addDays(day, -1))}
            scroll={false}
            aria-label="Previous day"
          >
            <Icon name="previous" size={18} />
          </Link>
          <Link
            className="hf-btn hf-btn-icon"
            href={linkTo(addDays(day, 1))}
            scroll={false}
            aria-label="Next day"
          >
            <Icon name="next" size={18} />
          </Link>
          <Link
            className={`hf-btn hf-btn-icon ${styles.onPhone}`}
            href="/settings"
            aria-label="Settings"
          >
            <Icon name="settings" />
          </Link>
        </header>
        {isLoaded && (
          <DayStrip
            now={isToday ? dayNow.minute : null}
            plans={plansAhead(entries)}
            progress={progress}
          />
        )}
      </div>

      {status === "loading" && <Loading />}
      {status === "failed" && <PartFailed what="this day" onRetry={retry} />}
      {isLoaded && (
        <>
          <div className={styles.columns}>
            <section className={`hf-panel ${styles.sheet}`} aria-label="Your day">
              <svg
                className={`${styles.fold} ${styles.onPc}`}
                width="29"
                height="29"
                aria-hidden="true"
              >
                <path d="M0 0H29V29Z" fill="var(--bg)" />
                <path d="M.5 .5L28.5 28.5H.5Z" fill="var(--raised)" stroke="var(--axis)" />
              </svg>
              <div className="hf-legend">
                <span>
                  <i className="hf-dash" />
                  Planned
                </span>
                <span>
                  <i className="hf-done" />
                  Done
                </span>
                <span>
                  <i className="hf-live" />
                  Recording
                </span>
                <span>
                  <i className="hf-unplanned" />
                  Unplanned
                </span>
              </div>
              <Timeline
                key={day}
                day={day}
                entries={entries}
                gaps={gaps}
                dayNow={dayNow}
              >
                <div>
                  <h2 className="hf-h2">Nothing planned yet</h2>
                  <p className="hf-small">
                    Start with one thing you know you will do. You can add the rest as
                    you go.
                  </p>
                </div>
                <button
                  type="button"
                  className="hf-btn hf-btn-main"
                  onClick={() => openDialog({ kind: "add", day })}
                >
                  Add a block
                </button>
                {isToday && !running && (
                  <button
                    type="button"
                    className="hf-btn"
                    onClick={() =>
                      afterOldTimer(() => openDialog({ kind: "add", day, mode: "now" }))
                    }
                  >
                    Record what I&apos;m doing now
                  </button>
                )}
              </Timeline>
            </section>
            <aside className={styles.aside} aria-label="Recording, what to fill in and what to plan">
              <RecordingPanel isLarge />
              <ToFillIn day={day} entries={entries} gaps={gaps} dayNow={dayNow} />
              <TasksToPlan day={day} dayNow={dayNow} />
            </aside>
          </div>
        </>
      )}
    </>
  );
}

/** Opens today with the present moment in view, and other days in the morning. */
function useOpening(day: Day | null, top: React.RefObject<HTMLElement | null>) {
  const openedAt = useRef<Day | null>(null);
  useEffect(() => {
    if (!day || openedAt.current === day) return;
    openedAt.current = day;
    const place = (selector: string) =>
      document.querySelector(selector)?.getBoundingClientRect().top;
    const now = place("[data-now]");
    const morning = place("[data-opens]");
    if (now !== undefined) {
      scrollTo({ top: Math.max(0, now + scrollY - innerHeight * 0.4) });
    } else if (morning !== undefined) {
      // Just below what stays at the top.
      const covered = (top.current?.offsetHeight ?? 0) + 24;
      scrollTo({ top: Math.max(0, morning + scrollY - covered) });
    }
  }, [day, top]);
}
