"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/icon";
import { addDays, isDay, longDay, shortDay, type Day } from "@/lib/dates";
import { gapsOn, plansAhead } from "@/lib/day-view";
import { duration } from "@/lib/time";
import { useAppData } from "../app-data";
import { useDay, useDayNow } from "../day-store";
import { useDialogs } from "../dialogs";
import { Loading } from "../loading-states";
import { RecordingPanel } from "../recording-panels";
import { useRecording } from "../use-recording";
import { TimeLeft } from "./time-left";
import { Timeline } from "./timeline";
import { ToFillIn } from "./to-fill-in";
import styles from "./today.module.css";

export function Today() {
  const { profile } = useAppData();
  const { today } = useDayNow();
  const wanted = useSearchParams().get("day");
  const day = isDay(wanted) ? wanted : today;
  const isToday = day === today;
  const { status, entries, blanks, dayNow, retry } = useDay(day);
  const openDialog = useDialogs();
  const { running, afterOldTimer } = useRecording();

  const planned = entries.reduce(
    (sum, { plan }) => sum + (plan ? plan.end - plan.start : 0),
    0,
  );
  const recorded = Math.round(
    entries.reduce((sum, { parts }) => sum + parts.reduce((n, p) => n + p.minutes, 0), 0),
  );
  const gaps = gapsOn(day, entries, blanks, profile.day_end, dayNow);
  const isLoaded = status === "loaded";
  useOpenAtNow(isLoaded ? day : null, isToday);

  const linkTo = (other: Day) => (other === today ? "/today" : `/today?day=${other}`);

  return (
    <>
      <header className="hf-row">
        <div className={styles.title} aria-live="polite">
          <h1 className="page-title" tabIndex={-1}>
            <span className={styles.onPc}>{longDay(day)}</span>
            <span className={styles.onPhone}>{shortDay(day)}</span>
          </h1>
          {isLoaded && (
            <p className="hf-small">
              {entries.length ? (
                <>
                  {duration(planned)} planned, {duration(recorded)}{" "}
                  <span className={styles.onPc}>recorded</span>
                  <span className={styles.onPhone}>done</span>
                </>
              ) : (
                "Nothing planned yet"
              )}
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
        <button
          type="button"
          className={`hf-btn ${styles.onPc}`}
          onClick={() => openDialog({ kind: "add", day })}
        >
          <Icon name="plus" size={16} />
          Add block
        </button>
      </header>

      {status === "loading" && <Loading />}
      {status === "failed" && (
        <section className={`hf-panel ${styles.failed}`} role="alert">
          <div>
            <h2 className="hf-h2">We could not load this day</h2>
            <p className="hf-small">
              Your connection may be down, or something went wrong on our side.
              Everything you saved is safe.
            </p>
          </div>
          <button type="button" className="hf-btn hf-btn-main" onClick={retry}>
            Try again
          </button>
        </section>
      )}
      {isLoaded && (
        <>
          {isToday && (
            <TimeLeft
              now={dayNow.minute}
              day={{ start: profile.day_start, end: profile.day_end }}
              plans={plansAhead(entries)}
            />
          )}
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
            <aside className={styles.aside} aria-label="Recording and what to fill in">
              <RecordingPanel isLarge />
              <ToFillIn day={day} entries={entries} gaps={gaps} dayNow={dayNow} />
            </aside>
          </div>
        </>
      )}
    </>
  );
}

/** Opens today with the present moment in view, and other days at the top. */
function useOpenAtNow(day: Day | null, isToday: boolean) {
  const openedAt = useRef<Day | null>(null);
  useEffect(() => {
    if (!day || openedAt.current === day) return;
    openedAt.current = day;
    const line = isToday && document.querySelector("[data-now]");
    const top = line
      ? line.getBoundingClientRect().top + scrollY - innerHeight * 0.4
      : 0;
    scrollTo({ top: Math.max(0, top) });
  }, [day, isToday]);
}
