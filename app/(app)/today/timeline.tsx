"use client";

import { useEffect, useRef, useState } from "react";
import type { Day } from "@/lib/dates";
import { hoursShown, slotAt, snapStart, type Span } from "@/lib/day-plan";
import { boxesFor, isUnanswered, type Box, type DayNow, type Entry } from "@/lib/day-view";
import { duration, toClock } from "@/lib/time";
import { useAppData } from "../app-data";
import { useDayStore } from "../day-store";
import { useDialogs } from "../dialogs";
import { TASK_DRAG, TASK_LENGTH, usePlanTask } from "../use-plan-task";
import { useRecording } from "../use-recording";
import { DidIt, PlanAnswers, TimelineBox, wordsHeight } from "./timeline-box";
import styles from "./today.module.css";

const HOUR_HEIGHT = 80;
/** Mouse movement below this is a click. */
const DRAG_FROM = 4;

/** The least height for the one line of words in a gap. */
const GAP_WORDS = 20;

type Drag = { key: string; start: number };

/** Follows a mouse or pen from the moment it is pressed on a block. */
function useDragging(minuteAt: (clientY: number) => number, limits: Span) {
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

  function move({ entry, start: before, end }: Box, start: number) {
    const { block } = entry;
    void save({
      changes: {
        blocks: [{ id: block.id, plan_start: start, plan_end: start + end - before }],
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
      const { start, end } = pressed.box;
      setDrag({
        key: box.key,
        start: snapStart(
          minuteAt(event.clientY) - pressed.grabbedAt,
          end - start,
          limits,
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
  const { profile } = useAppData();
  const { didAsPlanned, skip } = useRecording();
  const openDialog = useDialogs();
  const lane = useRef<HTMLDivElement>(null);
  const now = day === dayNow.today ? dayNow.minute : null;
  const boxes = boxesFor(entries, dayNow);
  const hours = hoursShown({ start: profile.day_start, end: profile.day_end }, boxes);
  const limits = { start: hours.first * 60, end: hours.last * 60 };
  const y = (minute: number) => ((minute - limits.start) * HOUR_HEIGHT) / 60;
  const minuteAt = (clientY: number) =>
    limits.start +
    ((clientY - lane.current!.getBoundingClientRect().top) / HOUR_HEIGHT) * 60;
  const { drag, handlers, endedDrag } = useDragging(minuteAt, limits);
  const drop = useTaskDrop(
    (clientY) => snapStart(minuteAt(clientY), TASK_LENGTH, limits),
    day,
  );

  const height = y(limits.end);
  const showNow = now !== null && now >= limits.start && now <= limits.end;
  const emptyFrom = Math.max(profile.day_start, now ?? 0);

  function addAt(minute: number) {
    if (minute >= limits.end) return;
    const slot = slotAt(minute, boxes);
    const middle = Math.min(slot.start + 30, slot.end);
    const isOver = day < dayNow.today || (now !== null && middle <= now);
    if (!isOver) return openDialog({ kind: "add", day, time: slot });
    const end = now === null ? slot.end : Math.min(slot.end, now);
    openDialog({ kind: "add", mode: "did", day, time: { ...slot, end } });
  }

  // In time order, so Tab moves through the day from morning to evening.
  const inOrder = [
    ...boxes.map((box) => ({ start: box.start, box, gap: null })),
    ...placeGaps(gaps, boxes, y).map((gap) => ({ start: gap.start, box: null, gap })),
  ].sort((a, b) => a.start - b.start);

  return (
    <div className={`hf-tl ${styles.timeline}`} style={{ height: height + 12 }}>
      {Array.from({ length: hours.last - hours.first + 1 }, (_, i) => {
        const top = i * HOUR_HEIGHT;
        const hidden = showNow && Math.abs(top - y(now)) < 20;
        return (
          <div key={i} className="hf-hour" style={{ top }} aria-hidden="true">
            {!hidden && <span className="hf-mono">{toClock((hours.first + i) * 60)}</span>}
          </div>
        );
      })}
      {/* A shortcut for the mouse. The Add button does the same for everyone. */}
      <div
        ref={lane}
        data-lane
        className={`hf-lane ${styles.lane}`}
        {...drop.handlers}
        onClick={(event) => {
          if (event.target === lane.current) addAt(minuteAt(event.clientY));
        }}
      >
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
          const { block, plan, recordings } = entry;
          const isDragged = drag?.key === box.key;
          const start = isDragged ? drag.start : box.start;
          const open = () => openDialog({ kind: "block", blockId: block.id });
          const isAsking = box.kind === "plan" && isUnanswered(entry, dayNow);
          const toFill = inOrder.find(({ gap }) => gap?.inside === box)?.gap;
          // Once something is recorded, moving the plan would change history.
          const canDrag = box.kind === "plan" && !recordings.length;
          return (
            <TimelineBox
              key={box.key}
              box={box}
              start={start}
              hourHeight={HOUR_HEIGHT}
              isDragged={isDragged}
              style={{
                top: y(start) + 1,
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
                isAsking &&
                plan && (
                  <PlanAnswers
                    name={block.name}
                    onDid={() => didAsPlanned(block, plan)}
                    onChange={open}
                    onSkip={() => skip(block)}
                  />
                )
              }
              shortAnswer={
                isAsking &&
                plan && (
                  <DidIt name={block.name} onDid={() => didAsPlanned(block, plan)} />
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
        {showNow && (
          <div
            className={`hf-now ${styles.now}`}
            style={{ top: y(now) }}
            data-now
            aria-hidden="true"
          >
            <span className="hf-mono">{toClock(now)}</span>
          </div>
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
              top: Math.max(20, Math.min(y(emptyFrom) + 24, height - 240)),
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
