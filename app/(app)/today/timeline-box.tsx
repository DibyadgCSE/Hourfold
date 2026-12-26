import { focusPageTitle } from "@/components/focus";
import { planTimes, timesOn, type Box } from "@/lib/day-view";
import { toClock, toEndField, toField } from "@/lib/time";
import { useLabel } from "../use-label";
import styles from "./today.module.css";

/** This late, or this early, still counts as on time in the drawing. */
const ON_TIME = 5;
/** The room for two lines and a row of buttons. */
const ROOM_FOR_ANSWERS = 72;
/** The room for one small button beside the name. */
const ROOM_FOR_ONE = 32;

/** The room for a second line, with the times. */
const ROOM_FOR_TIMES = 48;

const heightOf = (box: Box, hourHeight: number) =>
  Math.max(box.isLive ? 24 : 15, ((box.end - box.start) * hourHeight) / 60 - 3);

/** How far down the words of a block reach, so that a gap can stay clear of them. */
export function wordsHeight(box: Box, hourHeight: number) {
  const height = heightOf(box, hourHeight);
  if (height < 44) return height;
  return box.kind === "plan" && height >= ROOM_FOR_TIMES ? 48 : 28;
}

/** One rectangle on the timeline. All of it is a button that opens the block. */
export function TimelineBox({
  box,
  hourHeight,
  isDragged,
  style,
  button,
  answers,
  shortAnswer,
  fillIn,
}: {
  box: Box;
  hourHeight: number;
  isDragged: boolean;
  style: React.CSSProperties;
  button: React.ComponentProps<"button">;
  answers: React.ReactNode;
  /** For a block without the room for all answers. */
  shortAnswer: React.ReactNode;
  /** For a gap inside the plan without room for its own words. */
  fillIn?: React.ReactNode;
}) {
  const labelOf = useLabel();
  const { block, parts, wholePlan, day } = box.entry;
  const isPlan = box.kind === "plan";
  const wasPlanned = block.plan_start !== null;
  const label = labelOf(block) ?? (wasPlanned ? "" : "Unplanned");
  const length = box.end - box.start;
  const height = heightOf(box, hourHeight);

  const showsAnswers = Boolean(answers) && height >= ROOM_FOR_ANSWERS;
  const showsOne = Boolean(shortAnswer) && !showsAnswers && height >= ROOM_FOR_ONE;
  const showsTimes = isPlan && height >= ROOM_FOR_TIMES && !showsAnswers;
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
        : `, did ${toField(parts[0]!.start)}–${toEndField(parts[0]!.end)}`
      : "";
  // Only the part on its own day can be dragged, and then the end moves along.
  const start = box.start;
  const moved = wholePlan && day === block.day ? start - wholePlan.start : 0;
  const times =
    isPlan && wholePlan
      ? planTimes(box.entry, {
          start: wholePlan.start + moved,
          end: wholePlan.end + moved,
        })
      : { ...timesOn(day, box), ...(box.isLive && { to: "now" }) };
  const words = (
    <>
      <div className="hf-row">
        <b>{block.name}</b>
        {label && <span className="hf-small">{label}</span>}
        <span className={`hf-mono hf-end ${box.isOver ? "hf-over" : ""}`}>
          {isDragged && height < ROOM_FOR_TIMES
            ? toClock(start)
            : showsOne || (fillIn && !showsTimes)
              ? ""
              : box.note}
        </span>
        {fillIn && !showsTimes && <span className={styles.fillInRoom} />}
      </div>
      {showsTimes && (
        <div className={`hf-mono hf-block-times ${fillIn ? styles.besideFillIn : ""}`}>
          {times.from}–{times.to}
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
          `${times.from} to ${times.to}`,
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
      {fillIn && (
        <div
          className={styles.fillIn}
          style={{ top: showsTimes ? top + lineHeight : top, height: lineHeight }}
        >
          {fillIn}
        </div>
      )}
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
