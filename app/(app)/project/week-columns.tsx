import { weekday, type Day } from "@/lib/dates";
import type { ProjectView } from "@/lib/projects";
import { duration } from "@/lib/time";
import styles from "./project.module.css";

const HEIGHT = 88;

/** One solid column for each day of this week. The largest sets the scale. */
export function WeekColumns({ week, today }: { week: ProjectView["week"]; today: Day }) {
  const most = Math.max(60, ...week.map(({ minutes }) => minutes));
  return (
    <section>
      <h2 className={`hf-h2 ${styles.sideTitle}`}>Time this week</h2>
      <ul className={styles.week}>
        {week.map(({ day, minutes }) => {
          const whole = Math.round(minutes);
          return (
            <li key={day} data-today={day === today || undefined}>
              <span className="visually-hidden">
                {weekday(day)}, {duration(whole)}
              </span>
              <span className={`hf-mono ${styles.figure}`} aria-hidden="true">
                {whole > 0 &&
                  `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`}
              </span>
              <span className={styles.column} style={{ height: HEIGHT }}>
                <i style={{ height: (HEIGHT * minutes) / most }} />
              </span>
              <span className={styles.day} aria-hidden="true">
                {weekday(day)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
