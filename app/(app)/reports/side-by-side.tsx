import type { Span } from "@/lib/day-plan";
import type { Entry } from "@/lib/day-view";
import { toClock } from "@/lib/time";
import styles from "./reports.module.css";

/** Narrower than this part of the day, a name does not fit. */
const ROOM_FOR_NAME = 0.065;

type Piece = Span & { key: string; name: string; look: string; isLive?: boolean };

/** The plan of a day above what really happened, on one line of time. */
export function SideBySide({ entries, day }: { entries: Entry[]; day: Span }) {
  const planned: Piece[] = entries.flatMap(({ block, plan }) =>
    plan ? [{ ...plan, key: block.id, name: block.name, look: "hf-planned" }] : [],
  );
  const did: Piece[] = entries.flatMap(({ block, parts }) =>
    parts.map(({ start, end, isLive, recording }) => ({
      start,
      end,
      isLive,
      key: recording.id,
      name: block.name,
      look: isLive ? "hf-live" : block.plan_start === null ? "hf-unplanned" : "hf-done",
    })),
  );
  const all = [...planned, ...did];
  const start = Math.min(day.start, ...all.map((piece) => piece.start));
  const end = Math.max(start + 60, ...all.map((piece) => piece.end));
  const inOrder = (pieces: Piece[]) => pieces.sort((a, b) => a.start - b.start);
  const lane = { from: start, length: end - start };
  return (
    <section className={`hf-panel ${styles.lanes}`}>
      <h2 className="hf-h2">Your day, side by side</h2>
      <Lane {...lane} name="Planned" pieces={inOrder(planned)} />
      <Lane {...lane} name="Did" pieces={inOrder(did)} />
      <div className={`hf-mono hf-small ${styles.scale}`} aria-hidden="true">
        <span>{toClock(start)}</span>
        <span>{toClock(Math.round((start + end) / 2))}</span>
        <span>{toClock(end)}</span>
      </div>
    </section>
  );
}

function Lane({
  name,
  pieces,
  from,
  length,
}: {
  name: string;
  pieces: Piece[];
  from: number;
  length: number;
}) {
  const share = (minutes: number) => (100 * minutes) / length;
  return (
    <div className={styles.lane}>
      <span className="hf-small">{name}</span>
      <ul aria-label={name}>
        {pieces.map(({ key, name, start, end, look, isLive }) => {
          const times = `${toClock(start)}–${isLive ? "now" : toClock(end)}`;
          return (
            <li
              key={key}
              className={look}
              title={`${name}, ${times}`}
              style={{
                left: `${share(start - from)}%`,
                width: `max(3px, calc(${share(end - start)}% - 2px))`,
              }}
            >
              {(end - start) / length > ROOM_FOR_NAME && (
                <span aria-hidden="true">{name}</span>
              )}
              <span className="visually-hidden">
                {name}, {times}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
