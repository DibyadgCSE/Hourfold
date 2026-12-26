"use client";

import { useEffect, useRef, useState } from "react";
import type { Day } from "@/lib/dates";
import { MORNING, opensAt, snapStart, type Span } from "@/lib/day-plan";
import { boxesFor, isUnanswered, type Box, type DayNow, type Entry } from "@/lib/day-view";
import { duration, MINUTES_IN_DAY, toClock } from "@/lib/time";
import { useDayStore } from "../day-store";
import { useDialogs } from "../dialogs";
import { TASK_DRAG, TASK_LENGTH, usePlanTask } from "../use-plan-task";
import { useRecording } from "../use-recording";
import { DidIt, PlanAnswers, TimelineBox, wordsHeight } from "./timeline-box";
import styles from "./today.module.css";

const HOUR_HEIGHT = 80;
const HOURS = MINUTES_IN_DAY / 60;
const WHOLE_DAY: Span = { start: 0, end: MINUTES_IN_DAY };
const y = (minute: number) => (minute * HOUR_HEIGHT) / 60;
/** Mouse movement below this is a click. */
const DRAG_FROM = 4;

/** The least height for the one line of words in a gap. */
const GAP_WORDS = 20;

/** All of it, also the part after midnight. */
const planLength = ({ wholePlan }: Entry) =>
  wholePlan ? wholePlan.end - wholePlan.start : 0;

type Drag = { key: string; start: number };

/** Follows a mouse or pen from the moment it is pressed on a block. */
function useDragging(minuteAt: (clientY: number) => number) {
  const { save } = useDayStore();
  const [drag, setDrag] = useState<Drag | null>(null);
  const press = useRef<{ box: Box; y: number; grabbedAt: number } | null>(null);
  const skipClick = useRef(false);

  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      press.current = null;
      setDrag(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isDragging]);

  function stop() {
    press.current = null;
    setDrag(null);
  }

  function move({ entry }: Box, start: number) {
    const { block } = entry;
    void save({
      changes: {
        blocks: [{ id: block.id, plan_start: start, plan_end: start + planLength(entry) }],
      },
      saved: `${block.name} moved to ${toClock(start)}`,
      undone: `${block.name} moved back`,
    });
  }

  const handlers = (box: Box) => ({
    onPointerDown(event: React.PointerEvent) {
      skipClick.current = false;
      // A finger scrolls the page. On touch, the block's details change its time.
      if (event.button !== 0 || event.pointerType === "touch") return;
      press.current = {
        box,
        y: event.clientY,
        grabbedAt: minuteAt(event.clientY) - box.start,
      };
    },
    onPointerMove(event: React.PointerEvent) {
      const pressed = press.current;
      if (!pressed) return;
      if (!drag) {
        if (Math.abs(event.clientY - pressed.y) < DRAG_FROM) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        skipClick.current = true;
      }
      const length = planLength(pressed.box.entry);
      const isLate = pressed.box.entry.wholePlan!.end > MINUTES_IN_DAY;
      setDrag({
        key: box.key,
        start: snapStart(
          minuteAt(event.clientY) - pressed.grabbedAt,
          length,
          // One that already goes on after midnight only has to start today.
          isLate ? { start: 0, end: MINUTES_IN_DAY - 15 + length } : WHOLE_DAY,
        ),
      });
    },
    onPointerUp() {
      const pressed = press.current;
      if (pressed && drag && drag.start !== pressed.box.start) {
        move(pressed.box, drag.start);
      }
      stop();
    },
    onPointerCancel: stop,
  });

  /** True when the click that just happened was the end of a drag. */
  const endedDrag = () => {
    const ended = skipClick.current;
    skipClick.current = false;
    return ended;
  };
  return { drag, handlers, endedDrag };
}

/** The tallest part of a stretch that none of the others cover. */
function clearPart(whole: Span, others: Span[]): Span {
  let best = { start: whole.start, end: whole.start };
  let from = whole.start;
  const edge = { start: whole.end, end: whole.end };
  for (const { start, end } of [...others, edge].sort((a, b) => a.start - b.start)) {
    const to = Math.min(start, whole.end);
    if (to - from > best.end - best.start) best = { start: from, end: to };
    from = Math.max(from, end);
  }
  return best;
}

/**
 * A gap can lie inside a plan that was done later, or only partly. Its words go
 * where the plan has none. Without room for that, the plan it is `inside` shows a
 * small "Fill in" of its own.
 */
function placeGaps(gaps: Span[], boxes: Box[], y: (minute: number) => number) {
  const words = boxes.map((box) => ({
    start: y(box.start),
    end: y(box.start) + 1 + wordsHeight(box, HOUR_HEIGHT),
  }));
  return gaps.map((gap) => {
    const whole = { start: y(gap.start), end: y(gap.end) };
    const clear = clearPart(whole, words);
    if (clear.end - clear.start >= GAP_WORDS) {
      return { ...gap, top: clear.start, bottom: clear.end, inside: null };
    }
    const inside = boxes.find(
      (box) => box.kind === "plan" && box.start < gap.end && box.end > gap.start,
    );
    return { ...gap, top: whole.start, bottom: whole.end, inside: inside ?? null };
  });
}

/** Lets a task land on the day, and shows where it would. */
function useTaskDrop(startAt: (clientY: number) => number, day: Day) {
  const planTask = usePlanTask();
  const [landing, setLanding] = useState<number | null>(null);
  const isTask = (event: React.DragEvent) => event.dataTransfer.types.includes(TASK_DRAG);
  const handlers = {
    onDragOver(event: React.DragEvent) {
      if (!isTask(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setLanding(startAt(event.clientY));
    },
    onDragLeave(event: React.DragEvent) {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setLanding(null);
      }
    },
    onDrop(event: React.DragEvent) {
      if (!isTask(event)) return;
      event.preventDefault();
      setLanding(null);
      planTask(event.dataTransfer.getData(TASK_DRAG), day, startAt(event.clientY));
    },
  };
  return { landing, handlers };
}

export function Timeline({
  day,
  entries,
  gaps,
  dayNow,
  children,
}: {
  day: Day;
  entries: Entry[];
  gaps: Span[];
  dayNow: DayNow;
  /** What to say when the day is empty. */
  children: React.ReactNode;
}) {
  const { didAsPlanned, skip } = useRecording();
  const openDialog = useDialogs();
  const lane = useRef<HTMLDivElement>(null);
  const now = day === dayNow.today ? dayNow.minute : null;
  const boxes = boxesFor(entries, dayNow);
  const minuteAt = (clientY: number) =>
    ((clientY - lane.current!.getBoundingClientRect().top) / HOUR_HEIGHT) * 60;
  const { drag, handlers, endedDrag } = useDragging(minuteAt);
  const drop = useTaskDrop(
    (clientY) => snapStart(minuteAt(clientY), TASK_LENGTH, WHOLE_DAY),
    day,
  );

  const height = y(MINUTES_IN_DAY);

  // In time order, so Tab moves through the day from morning to evening.
  const inOrder = [
    ...boxes.map((box) => ({ start: box.start, box, gap: null })),
    ...placeGaps(gaps, boxes, y).map((gap) => ({ start: gap.start, box: null, gap })),
  ].sort((a, b) => a.start - b.start);

  return (
    <div className={`hf-tl ${styles.timeline}`} style={{ height: height + 12 }}>
      {Array.from({ length: HOURS + 1 }, (_, i) => {
        const top = i * HOUR_HEIGHT;
        const hidden = now !== null && Math.abs(top - y(now)) < 20;
        return (
          <div key={i} className="hf-hour" style={{ top }} aria-hidden="true">
            {!hidden && <span className="hf-mono">{toClock(i * 60)}</span>}
          </div>
        );
      })}
      <div ref={lane} data-lane className="hf-lane" {...drop.handlers}>
        {inOrder.map(({ box, gap }) => {
          if (gap) {
            if (gap.inside) return null;
            const length = duration(gap.end - gap.start);
            return (
              <button
                key={`gap ${gap.start}`}
                type="button"
                className="hf-gap"
                style={{
                  top: gap.top + 1,
                  height: Math.max(17, gap.bottom - gap.top - 3),
                }}
                onClick={() => openDialog({ kind: "gap", day, time: gap })}
              >
                <span>
                  {length} not recorded{" "}
                  <span className="visually-hidden">
                    from {toClock(gap.start)} to {toClock(gap.end)}
                  </span>
                </span>{" "}
                <b>Fill in</b>
              </button>
            );
          }
          const { entry, column, columns } = box;
          const { block, recordings } = entry;
          const isDragged = drag?.key === box.key;
          const shown = isDragged
            ? {
                ...box,
                start: drag.start,
                end: Math.min(MINUTES_IN_DAY, drag.start + planLength(entry)),
              }
            : box;
          const open = () => openDialog({ kind: "block", blockId: block.id });
          const isAsking = box.kind === "plan" && isUnanswered(entry, dayNow);
          const toFill = inOrder.find(({ gap }) => gap?.inside === box)?.gap;
          // Once something is recorded, moving the plan would change history.
          const canDrag =
            box.kind === "plan" && !recordings.length && block.day === day;
          return (
            <TimelineBox
              key={box.key}
              box={shown}
              hourHeight={HOUR_HEIGHT}
              isDragged={isDragged}
              style={{
                top: y(shown.start) + 1,
                left: `${(100 * column) / columns}%`,
                width: `calc(${100 / columns}% - ${columns > 1 ? 4 : 0}px)`,
              }}
              button={{
                ...(canDrag && handlers(box)),
                onClick: () => {
                  if (!endedDrag()) open();
                },
              }}
              answers={
                isAsking && (
                  <PlanAnswers
                    name={block.name}
                    onDid={() => didAsPlanned(block)}
                    onChange={open}
                    onSkip={() => skip(block)}
                  />
                )
              }
              shortAnswer={
                isAsking && (
                  <DidIt name={block.name} onDid={() => didAsPlanned(block)} />
                )
              }
              fillIn={
                toFill && (
                  <button
                    type="button"
                    aria-label={`Fill in, ${duration(toFill.end - toFill.start)} not recorded from ${toClock(toFill.start)} to ${toClock(toFill.end)}`}
                    onClick={() => openDialog({ kind: "gap", day, time: toFill })}
                  >
                    Fill in
                  </button>
                )
              }
            />
          );
        })}
        {now !== null && (
          <div
            className={`hf-now ${styles.now}`}
            style={{ top: y(now) }}
            data-now
            aria-hidden="true"
          >
            <span className="hf-mono">{toClock(now)}</span>
          </div>
        )}
        {/* Where the page opens when there is no present moment to open at. */}
        {now === null && (
          <div className={styles.opens} style={{ top: y(opensAt(boxes)) }} data-opens />
        )}
        {drop.landing !== null && (
          <div
            className={`hf-block hf-planned ${styles.landing}`}
            style={{
              top: y(drop.landing) + 1,
              height: (TASK_LENGTH * HOUR_HEIGHT) / 60 - 3,
            }}
          >
            <div className="hf-block-text hf-mono">
              {toClock(drop.landing)}–{toClock(drop.landing + TASK_LENGTH)}
            </div>
          </div>
        )}
        {!entries.length && (
          <div
            className={styles.empty}
            style={{
              top: Math.max(20, Math.min(y(now ?? MORNING) + 24, height - 240)),
              // Still there, because a browser loses a drop on what is removed.
              visibility: drop.landing === null ? undefined : "hidden",
            }}
          >
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
