import { dayAndMonth, weekday, type Day } from "@/lib/dates";
import { hoursAndMinutes, type DayTotal } from "@/lib/report";
import { duration } from "@/lib/time";
import styles from "./reports.module.css";

const HEIGHT = 200;

/** One column for each day of a week. Pressing one opens the report of the day. */
export function DayByDay({
  days,
  today,
  onPick,
}: {
  days: DayTotal[];
  today: Day;
  onPick: (day: Day) => void;
}) {
  const most = Math.max(60, ...days.flatMap((day) => [day.planned, day.recorded]));
  // Leaves room for the gap between the plan and what is over it.
  const tall = (minutes: number) => ((HEIGHT - 4) * minutes) / most;
  return (
    <section>
      <h2 className={`hf-h2 ${styles.head}`}>Day by day</h2>
      <div className="hf-cols">
        {days.map(({ day, planned, recorded }) => {
          const figure = recorded ? hoursAndMinutes(recorded) : "–";
          return (
            <button
              key={day}
              type="button"
              className={styles.day}
              disabled={day > today}
              aria-label={`${weekday(day)} ${figure}, ${dayAndMonth(day)}, ${duration(recorded)} recorded, ${duration(planned)} planned`}
              onClick={() => onPick(day)}
            >
              <span className="hf-col" style={{ height: HEIGHT }}>
                {planned > 0 && (
                  <u style={{ height: tall(planned) }}>
                    {recorded > 0 && (
                      <i style={{ height: `${100 * Math.min(1, recorded / planned)}%` }} />
                    )}
                  </u>
                )}
                {recorded > planned && (
                  <i
                    className={`hf-over-part ${planned ? "" : styles.unplanned}`}
                    style={{
                      bottom: planned ? tall(planned) + 2 : 0,
                      height: Math.max(3, tall(recorded - planned)),
                    }}
                  />
                )}
              </span>
              <span className="hf-day">{weekday(day)}</span>{" "}
              <span className={`hf-mono hf-small ${styles.figure}`}>{figure}</span>
            </button>
          );
        })}
      </div>
      <p className={`hf-small ${styles.hint}`}>
        Hours recorded. Pick a day to open its report.
      </p>
    </section>
  );
}
