import { focusPageTitle } from "@/components/focus";
import type { Box } from "@/lib/day-view";
import { toClock } from "@/lib/time";
import { useLabel } from "../use-label";
import styles from "./today.module.css";

/** This late, or this early, still counts as on time in the drawing. */
const ON_TIME = 5;
/** The room for two lines and a row of buttons. */
const ROOM_FOR_ANSWERS = 72;
/** The room for one small button beside the name. */
const ROOM_FOR_ONE = 32;

/** One rectangle on the timeline. All of it is a button that opens the block. */
export function TimelineBox({
  box,
  start,
  hourHeight,
  isDragged,
  style,
  button,
  answers,
  shortAnswer,
}: {
  box: Box;
  /** Differs from the box while it is dragged. */
  start: number;
  hourHeight: number;
  isDragged: boolean;
  style: React.CSSProperties;
  button: React.ComponentProps<"button">;
  answers: React.ReactNode;
  /** For a block without the room for all answers. */
  shortAnswer: React.ReactNode;
}) {
  const labelOf = useLabel();
  const { block, parts } = box.entry;
  const isPlan = box.kind === "plan";
  const wasPlanned = block.plan_start !== null;
  const label = labelOf(block) ?? (wasPlanned ? "" : "Unplanned");
  const length = box.end - box.start;
  const height = Math.max(box.isLive ? 24 : 15, (length * hourHeight) / 60 - 3);

  const showsAnswers = Boolean(answers) && height >= ROOM_FOR_ANSWERS;
  const showsOne = Boolean(shortAnswer) && !showsAnswers && height >= ROOM_FOR_ONE;
  const isTiny = height < 22;
  const lineHeight = isTiny ? 15 : 20;
  const outline = isPlan ? 1.5 : 0;
  // One line sits in the middle of a short block.
  const top =
    height < 44
      ? Math.max(0, (height - lineHeight) / 2 - outline)
      : showsAnswers
        ? 4
        : 7;

  const did =
    box.inside.length && !box.entry.isRunning
      ? parts.length > 1
        ? `, did in ${parts.length} parts`
        : `, did ${toClock(parts[0]!.start)}–${toClock(parts[0]!.end)}`
      : "";
  const words = (
    <>
      <div className="hf-row">
        <b>{block.name}</b>
        {label && <span className="hf-small">{label}</span>}
        <span className={`hf-mono hf-end ${box.isOver ? "hf-over" : ""}`}>
          {isDragged && height < 48 ? toClock(start) : showsOne ? "" : box.note}
        </span>
      </div>
      {isPlan && height >= 48 && !showsAnswers && (
        <div className="hf-mono hf-block-times">
          {toClock(start)}–{toClock(start + length)}
          {did}
        </div>
      )}
    </>
  );

  // The colour keeps an even margin of 2.5px inside the outline.
  const room = height - 2 * outline - 5;
  const fills = box.inside.map((part) => {
    const from =
      part.start - box.start <= ON_TIME ? 0 : (part.start - box.start) / length;
    const to =
      part.end >= box.end || (!part.isLive && box.end - part.end <= ON_TIME)
        ? 1
        : (part.end - box.start) / length;
    const fillHeight = Math.max(4, (to - from) * room);
    const fillTop = 2.5 + Math.min(from * room, room - fillHeight);
    return { part, fillTop, fillHeight };
  });

  const look = isPlan
    ? "hf-planned"
    : box.isLive
      ? "hf-live"
      : wasPlanned
        ? "hf-done"
        : "hf-unplanned";

  return (
    <div
      className={[
        "hf-block",
        look,
        isTiny && "hf-block-tiny",
        block.skipped && isPlan && "hf-skipped",
        isDragged && styles.dragged,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ ...style, height, right: "auto" }}
    >
      {fills.map(
        ({ part, fillTop, fillHeight }) =>
          !part.isLive && (
            <div
              key={part.recording.id}
              className="hf-fill"
              style={{ top: fillTop, height: fillHeight }}
            />
          ),
      )}
      <div
        className={`hf-block-text ${styles.text}`}
        style={{ paddingTop: top }}
        aria-hidden="true"
      >
        {words}
      </div>
      {fills.map(
        ({ part, fillTop, fillHeight }) =>
          part.isLive && (
            <div
              key={part.recording.id}
              className="hf-fill hf-fill-now"
              style={{ top: fillTop, height: fillHeight }}
              aria-hidden="true"
            >
              {/* The same words in white, cut off where the colour ends. */}
              <div
                className="hf-block-text"
                style={{ top: -fillTop, height: height - 3, paddingTop: top }}
              >
                {words}
              </div>
            </div>
          ),
      )}
      <button
        type="button"
        className={`hf-block-open ${styles.open}`}
        aria-label={[
          block.name,
          label,
          `${toClock(box.start)} to ${box.isLive ? "now" : toClock(box.end)}`,
          box.spoken,
        ]
          .filter(Boolean)
          .join(", ")}
        {...button}
      />
      {showsAnswers && (
        <div className={styles.answers} style={{ top: top + lineHeight + 4 }}>
          {answers}
        </div>
      )}
      {showsOne && <div className={styles.answer}>{shortAnswer}</div>}
    </div>
  );
}

/** The answers leave the page once given, so the focus needs a new place. */
const answer = (action: () => void) => () => {
  action();
  focusPageTitle();
};

export function DidIt({ name, onDid }: { name: string; onDid: () => void }) {
  return (
    <button
      type="button"
      className={`hf-btn hf-btn-small ${styles.did}`}
      aria-label={`Did it, ${name}`}
      onClick={answer(onDid)}
    >
      Did it
    </button>
  );
}

/** For a plan that is over: what happened? */
export function PlanAnswers({
  name,
  onDid,
  onChange,
  onSkip,
}: {
  name: string;
  onDid: () => void;
  onChange: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <DidIt name={name} onDid={onDid} />
      <button
        type="button"
        className="hf-btn hf-btn-small"
        aria-label={`Change times, ${name}`}
        onClick={onChange}
      >
        <span>
          Change<span className={styles.onWide}> times</span>
        </span>
      </button>
      <button
        type="button"
        className="hf-btn hf-btn-small"
        aria-label={`Skipped, ${name}`}
        onClick={answer(onSkip)}
      >
        Skipped
      </button>
    </>
  );
}
