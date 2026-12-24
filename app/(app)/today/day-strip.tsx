import { timeLeft, type Span } from "@/lib/day-plan";
import type { Progress } from "@/lib/progress";
import { duration, MINUTES_IN_DAY, toClock } from "@/lib/time";
import styles from "./today.module.css";

/**
 * The strip that stays in view: how much of the day is planned, how much of
 * that is done, and on today also the time that is left.
 */
export function DayStrip({
  now,
  plans,
  progress,
}: {
  /** Null on any other day than today. */
  now: number | null;
  /** Plans that still count for the time ahead. */
  plans: Span[];
  progress: Progress;
}) {
  const hasPlan = progress.planned > 0;
  if (now === null && !hasPlan) return null;
  return (
    <div className={`hf-left ${styles.strip}`}>
      {hasPlan && <Meters progress={progress} />}
      {now !== null && <TimeLeft now={now} plans={plans} />}
    </div>
  );
}

function TimeLeft({ now, plans }: { now: number; plans: Span[] }) {
  const { main, detail, passed } = timeLeft(now, plans);
  return (
    <section className={styles.left} aria-label="Time left today">
      <div className="hf-mono hf-clock">{toClock(now)}</div>
      <div>
        <div className="hf-left-main">{main}</div>
        <div className="hf-small">{detail}</div>
      </div>
      <div className="hf-daybar" aria-hidden="true">
        <span className="hf-mono">{toClock(0)}</span>
        <span>
          <i style={{ width: `${passed * 100}%` }} />
        </span>
        <span className="hf-mono">{toClock(MINUTES_IN_DAY)}</span>
      </div>
    </section>
  );
}

function Meters({ progress }: { progress: Progress }) {
  const { planned, done, percent } = progress;
  return (
    <section className={styles.meters} aria-label="Planned and done">
      <div>
        <div className="hf-left-main">{duration(planned)} planned</div>
        <div className="hf-small">
          {planned > MINUTES_IN_DAY ? "more than the" : "of the"}{" "}
          {duration(MINUTES_IN_DAY)} day
        </div>
        <div className={styles.meter} aria-hidden="true">
          <u style={{ width: `${Math.min(100, (100 * planned) / MINUTES_IN_DAY)}%` }} />
        </div>
      </div>
      <div>
        <div className="hf-left-main">{duration(done)} done</div>
        <div className="hf-small">{percent}% of your plan</div>
        <div className={styles.meter} aria-hidden="true">
          <u style={{ width: "100%" }}>
            <i style={{ width: `${percent}%` }} />
          </u>
        </div>
      </div>
    </section>
  );
}
