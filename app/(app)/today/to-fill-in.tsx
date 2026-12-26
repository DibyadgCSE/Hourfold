import type { Day } from "@/lib/dates";
import { lengthOf, type Span } from "@/lib/day-plan";
import { isUnanswered, planTimes, type DayNow, type Entry } from "@/lib/day-view";
import { duration, toClock } from "@/lib/time";
import { useDialogs } from "../dialogs";
import styles from "./today.module.css";

/** Everything on this day that still needs an answer, on PC. */
export function ToFillIn({
  day,
  entries,
  gaps,
  dayNow,
}: {
  day: Day;
  entries: Entry[];
  gaps: Span[];
  dayNow: DayNow;
}) {
  const openDialog = useDialogs();
  const open = [
    ...entries
      .filter((entry) => isUnanswered(entry, dayNow))
      .map((entry) => ({
        ...entry.plan!,
        ...planTimes(entry, entry.wholePlan!),
        name: entry.block.name,
        blockId: entry.block.id,
      })),
    ...gaps.map((gap) => ({
      ...gap,
      from: toClock(gap.start),
      to: toClock(gap.end),
      name: "Nothing planned",
      blockId: null,
    })),
  ].sort((a, b) => a.start - b.start);
  if (!open.length) return null;
  return (
    <section>
      <div className={styles.listHead}>
        <h2 className="hf-h2">To fill in</h2>
        <span className="hf-mono hf-small">{duration(lengthOf(open))}</span>
      </div>
      {open.map(({ start, end, from, to, name, blockId }) => {
        const times = `${from} to ${to}`;
        return (
          <div className="hf-item" key={blockId ?? start}>
            <div className="hf-grow">
              <div className={`hf-strong ${styles.wrap}`}>{name}</div>
              <div className="hf-mono hf-small">
                {from}–{to}
              </div>
            </div>
            <button
              type="button"
              className="hf-btn hf-btn-link"
              aria-label={blockId ? `Fill in ${name}, ${times}` : `Fill in ${times}`}
              onClick={() =>
                openDialog(
                  blockId
                    ? { kind: "block", blockId }
                    : { kind: "gap", day, time: { start, end } },
                )
              }
            >
              Fill in
            </button>
          </div>
        );
      })}
    </section>
  );
}
