import { timeLeft, type Span } from "@/lib/day-plan";
import { toClock } from "@/lib/time";
import styles from "./today.module.css";

/** The strip on Today. It counts to the end of the day set in Settings. */
export function TimeLeft({ now, day, plans }: { now: number; day: Span; plans: Span[] }) {
  const { main, detail, passed } = timeLeft(now, day, plans);
  return (
    <section className={`hf-left ${styles.strip}`} aria-label="Time left today">
      <div className="hf-mono hf-clock">{toClock(now)}</div>
      <div>
        <div className="hf-left-main">{main}</div>
        <div className="hf-small">{detail}</div>
      </div>
      <div className="hf-daybar" aria-hidden="true">
        <span className="hf-mono">{toClock(day.start)}</span>
        <span>
          <i style={{ width: `${passed * 100}%` }} />
        </span>
        <span className="hf-mono">{toClock(day.end)}</span>
      </div>
    </section>
  );
}
