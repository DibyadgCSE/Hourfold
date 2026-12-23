"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { focusPageTitle } from "@/components/focus";
import { Icon } from "@/components/icon";
import {
  addDays,
  dayAndMonth,
  isDay,
  longDay,
  shortDay,
  startOfWeek,
  type Day,
} from "@/lib/dates";
import { entriesOn } from "@/lib/day-view";
import { reportOn, type BlockChange, type Report, type ReportRow } from "@/lib/report";
import { duration } from "@/lib/time";
import { useAppData } from "../app-data";
import { useDayNow, useDays } from "../day-store";
import { Loading, PartFailed } from "../loading-states";
import { useLabelled } from "../use-label";
import { DayByDay } from "./day-by-day";
import styles from "./reports.module.css";
import { SideBySide } from "./side-by-side";

type View = "day" | "week";

export function Reports() {
  const router = useRouter();
  const params = useSearchParams();
  const { profile } = useAppData();
  const { today } = useDayNow();
  const labelled = useLabelled();
  const view: View = params.get("view") === "week" ? "week" : "day";
  const wanted = params.get("day");
  const day = isDay(wanted) && wanted < today ? wanted : today;
  const firstDay = startOfWeek(day, profile.week_starts_on);
  const days =
    view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(firstDay, i)) : [day];
  const isLatest = days.at(-1)! >= today;
  const { status, rows, dayNow, retry } = useDays(days);

  function show(view: View, day: Day) {
    const query = new URLSearchParams();
    if (view === "week") query.set("view", "week");
    if (day < today) query.set("day", day);
    router.push(`/reports${query.size ? `?${query}` : ""}`, { scroll: false });
  }
  const step = view === "week" ? 7 : 1;

  const header = (
    <header className="hf-row hf-wrap">
      <button
        type="button"
        className="hf-btn hf-btn-icon"
        aria-label={`Previous ${view}`}
        onClick={() => show(view, addDays(day, -step))}
      >
        <Icon name="previous" size={18} />
      </button>
      {/* Not `disabled`, so the focus stays on it at the end of the line. */}
      <button
        type="button"
        className={`hf-btn hf-btn-icon ${styles.next}`}
        aria-label={`Next ${view}`}
        aria-disabled={isLatest}
        onClick={() => {
          if (!isLatest) show(view, addDays(day, step));
        }}
      >
        <Icon name="next" size={18} />
      </button>
      <p className={styles.range} aria-live="polite">
        <Range view={view} days={days} today={today} />
      </p>
      <div className={`hf-seg ${styles.views}`} role="group" aria-label="Report on">
        {(["day", "week"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={view === option}
            onClick={() => show(option, day)}
          >
            {option === "day" ? "Day" : "Week"}
          </button>
        ))}
      </div>
    </header>
  );

  if (status !== "loaded") {
    return (
      <>
        {header}
        <h1 className="visually-hidden" tabIndex={-1}>
          Reports
        </h1>
        {status === "loading" ? (
          <Loading />
        ) : (
          <PartFailed what="your report" onRetry={retry} />
        )}
      </>
    );
  }

  const report = reportOn({
    rows,
    days,
    dayEnd: profile.day_end,
    now: dayNow,
    labelOf: (block) => {
      const label = labelled(block);
      return { key: label?.id ?? null, name: label?.name ?? "No label" };
    },
  });
  const entries = view === "day" ? entriesOn(rows, day, dayNow) : [];

  return (
    <>
      {header}
      <h1 className={styles.finding} tabIndex={-1}>
        {report.finding}
      </h1>
      <Totals report={report} isGoingOn={days.includes(today)} today={today} />
      {entries.length > 0 && (
        <SideBySide
          entries={entries}
          day={{ start: profile.day_start, end: profile.day_end }}
        />
      )}
      {report.rows.length > 0 ? (
        <div className={styles.columns}>
          <Comparison rows={report.rows} />
          <aside aria-label={view === "week" ? "Day by day" : "What changed most"}>
            {view === "week" ? (
              <DayByDay
                days={report.days}
                today={today}
                onPick={(day) => {
                  show("day", day);
                  scrollTo({ top: 0 });
                  focusPageTitle();
                }}
              />
            ) : (
              <Changes changes={report.changes} />
            )}
          </aside>
        </div>
      ) : (
        <section className="hf-panel">
          <h2 className="hf-h2">No time here yet</h2>
          <p className="hf-small">
            Plan or record something, and this page shows where the time went.
          </p>
        </section>
      )}
    </>
  );
}

function Range({ view, days, today }: { view: View; days: Day[]; today: Day }) {
  const [first, last] = [days[0]!, days.at(-1)!];
  if (view === "week") {
    const name =
      last >= today ? "This week" : addDays(last, 7) >= today ? "Last week" : "Week";
    return (
      <>
        {name}, {dayAndMonth(first)} – {dayAndMonth(last)}
      </>
    );
  }
  return (
    <>
      {first === today && "Today, "}
      <span className={styles.onPc}>{longDay(first)}</span>
      <span className={styles.onPhone}>{shortDay(first)}</span>
    </>
  );
}

function Totals({
  report,
  isGoingOn,
  today,
}: {
  report: Report;
  isGoingOn: boolean;
  today: Day;
}) {
  const { planned, recorded, unplanned, notRecorded, fillIn, progress } = report;
  const total = (name: string, figure: number | string, more?: React.ReactNode) => (
    <div>
      <div className="hf-small">{name}</div>
      <div className="hf-stat hf-mono">
        {typeof figure === "number" ? duration(figure) : figure}
      </div>
      {more}
    </div>
  );
  return (
    <div className="hf-stats">
      {progress.planned > 0 &&
        total(
          "Plan done",
          `${progress.percent}%`,
          <div className="hf-small">
            {duration(progress.done)} of {duration(progress.planned)} planned
          </div>,
        )}
      {total(isGoingOn ? "Planned so far" : "Planned", planned)}
      {total("Recorded", recorded)}
      {total(
        "Unplanned",
        unplanned,
        unplanned > 0 && <div className="hf-small">part of recorded</div>,
      )}
      {total(
        "Not recorded",
        notRecorded,
        fillIn && (
          <Link
            className={`hf-btn hf-btn-link ${styles.fillIn}`}
            href={fillIn === today ? "/today" : `/today?day=${fillIn}`}
          >
            Fill in
          </Link>
        ),
      )}
    </div>
  );
}

function Comparison({ rows }: { rows: ReportRow[] }) {
  const most = Math.max(1, ...rows.flatMap((row) => [row.planned, row.recorded]));
  return (
    <section className="hf-panel">
      <div className={`hf-row hf-wrap ${styles.head}`}>
        <h2 className="hf-h2">Where your time went</h2>
        <div className="hf-legend hf-end">
          <span>
            <i className="hf-dash" />
            Planned
          </span>
          <span>
            <i className={styles.done} />
            Done
          </span>
          <span>
            <i className="hf-over-part" />
            Over plan
          </span>
          {rows.some(({ planned }) => !planned) && (
            <span>
              <i className={styles.unplanned} />
              Unplanned
            </span>
          )}
        </div>
      </div>
      {rows.map((row) => (
        <div className="hf-compare" key={row.key}>
          <b>{row.name}</b>
          <Bar row={row} most={most} />
          <span className={`hf-mono ${styles.recorded}`}>{duration(row.recorded)}</span>
          <span className={`hf-small ${row.isOver ? "hf-over" : ""}`}>{row.words}</span>
        </div>
      ))}
    </section>
  );
}

/** The dashed box is the plan. Time over it is a piece of its own. */
function Bar({ row, most }: { row: ReportRow; most: number }) {
  const { planned, recorded, isNamed } = row;
  const share = (minutes: number) => (100 * minutes) / most;
  const colour = isNamed ? styles.named : "";
  return (
    <span className="hf-bar" aria-hidden="true">
      {planned > 0 ? (
        <>
          <u style={{ width: `${share(planned)}%` }}>
            {recorded > 0 && (
              <i
                className={colour}
                style={{ width: `${100 * Math.min(1, recorded / planned)}%` }}
              />
            )}
          </u>
          {recorded > planned && (
            <i
              className="hf-over-part"
              style={{
                left: `calc(${share(planned)}% + 2px)`,
                width: `max(3px, calc(${share(recorded - planned)}% - 2px))`,
              }}
            />
          )}
        </>
      ) : (
        <i
          className={`hf-over-part ${colour || styles.unplanned}`}
          style={{ left: 0, width: `${share(recorded)}%` }}
        />
      )}
    </span>
  );
}

function Changes({ changes }: { changes: BlockChange[] }) {
  return (
    <section>
      <h2 className={`hf-h2 ${styles.head}`}>What changed most</h2>
      {!changes.length && <p className="hf-small">No big changes from your plan</p>}
      {changes.map(({ block, about, words, isOver }) => (
        <div className="hf-item" key={block.id}>
          <div className="hf-grow">
            <div className={`hf-strong ${styles.wrap}`}>{block.name}</div>
            <div className="hf-small">{about}</div>
          </div>
          <span className={`hf-mono ${styles.change} ${isOver ? "hf-over" : ""}`}>
            {words}
          </span>
        </div>
      ))}
    </section>
  );
}
