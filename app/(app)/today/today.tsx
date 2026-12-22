"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { useNow } from "@/components/use-now";
import { addDays, dayOf, isDay, longDay, minuteOf, shortDay, type Day } from "@/lib/dates";
import { lengthOf } from "@/lib/day-plan";
import { duration } from "@/lib/time";
import { AddBlockDialog, BlockDetailsDialog, type NewBlock } from "../block-dialogs";
import { useAppData } from "../app-data";
import { useDay, type Block } from "../blocks";
import { Loading } from "../loading-states";
import { TimeLeft } from "./time-left";
import { Timeline } from "./timeline";
import styles from "./today.module.css";

export function Today() {
  const { profile } = useAppData();
  const now = useNow();
  const today = dayOf(now);
  const wanted = useSearchParams().get("day");
  const day = isDay(wanted) ? wanted : today;
  const isToday = day === today;
  const { status, blocks, retry } = useDay(day);
  const [adding, setAdding] = useState<NewBlock | null>(null);
  const [opened, setOpened] = useState<Block | null>(null);

  const plans = blocks.map(({ plan_start, plan_end }) => ({
    start: plan_start,
    end: plan_end,
  }));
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
              {plans.length ? `${duration(lengthOf(plans))} planned` : "Nothing planned yet"}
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
          onClick={() => setAdding({ day })}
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
              now={minuteOf(now)}
              day={{ start: profile.day_start, end: profile.day_end }}
              plans={plans}
            />
          )}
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
            <Timeline
              key={day}
              blocks={blocks}
              now={isToday ? minuteOf(now) : null}
              onOpen={setOpened}
              onAdd={(time) => setAdding({ day, time })}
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
                onClick={() => setAdding({ day })}
              >
                Add a block
              </button>
            </Timeline>
          </section>
        </>
      )}

      {adding && <AddBlockDialog start={adding} onClose={() => setAdding(null)} />}
      {opened && <BlockDetailsDialog block={opened} onClose={() => setOpened(null)} />}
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
