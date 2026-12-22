"use client";

import { useEffect, useRef, useState } from "react";
import { hoursShown, placeSideBySide, slotAt, snapStart, type Span } from "@/lib/day-plan";
import { toClock } from "@/lib/time";
import { useAppData } from "../app-data";
import { useBlocks, type Block } from "../blocks";
import styles from "./today.module.css";

const HOUR_HEIGHT = 80;
/** Mouse movement below this is a click. */
const DRAG_FROM = 4;

type Drag = { id: string; start: number };

/** Follows a mouse or pen from the moment it is pressed on a block. */
function useDragging(minuteAt: (clientY: number) => number, limits: Span) {
  const { moveBlock } = useBlocks();
  const [drag, setDrag] = useState<Drag | null>(null);
  const press = useRef<{ block: Block; y: number; grabbedAt: number } | null>(null);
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

  const handlers = (block: Block) => ({
    onPointerDown(event: React.PointerEvent) {
      skipClick.current = false;
      // A finger scrolls the page. On touch, the block's details change its time.
      if (event.button !== 0 || event.pointerType === "touch") return;
      press.current = {
        block,
        y: event.clientY,
        grabbedAt: minuteAt(event.clientY) - block.plan_start,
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
      const { plan_start, plan_end } = pressed.block;
      setDrag({
        id: block.id,
        start: snapStart(
          minuteAt(event.clientY) - pressed.grabbedAt,
          plan_end - plan_start,
          limits,
        ),
      });
    },
    onPointerUp() {
      const pressed = press.current;
      if (pressed && drag && drag.start !== pressed.block.plan_start) {
        void moveBlock(pressed.block, drag.start);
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

export function Timeline({
  blocks,
  now,
  onOpen,
  onAdd,
  children,
}: {
  blocks: Block[];
  /** Minutes after midnight, or null when the day shown is not today. */
  now: number | null;
  onOpen: (block: Block) => void;
  onAdd: (time: Span) => void;
  /** What to say when the day is empty. */
  children: React.ReactNode;
}) {
  const { profile } = useAppData();
  const lane = useRef<HTMLDivElement>(null);
  const spans = blocks.map((block) => ({
    block,
    start: block.plan_start,
    end: block.plan_end,
  }));
  const hours = hoursShown({ start: profile.day_start, end: profile.day_end }, spans);
  const limits = { start: hours.first * 60, end: hours.last * 60 };
  const y = (minute: number) => ((minute - limits.start) * HOUR_HEIGHT) / 60;
  const minuteAt = (clientY: number) =>
    limits.start +
    ((clientY - lane.current!.getBoundingClientRect().top) / HOUR_HEIGHT) * 60;
  const { drag, handlers, endedDrag } = useDragging(minuteAt, limits);

  const height = y(limits.end);
  const showNow = now !== null && now >= limits.start && now <= limits.end;
  const emptyFrom = Math.max(profile.day_start, now ?? 0);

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
        className={`hf-lane ${styles.lane}`}
        onClick={(event) => {
          if (event.target !== lane.current) return;
          const minute = minuteAt(event.clientY);
          if (minute < limits.end) onAdd(slotAt(minute, spans));
        }}
      >
        {placeSideBySide(spans).map(({ span, column, columns }) => {
          const { block } = span;
          const isDragged = drag?.id === block.id;
          const start = isDragged ? drag.start : span.start;
          return (
            <TimelineBlock
              key={block.id}
              block={block}
              start={start}
              isDragged={isDragged}
              style={{
                top: y(start) + 1,
                left: `${(100 * column) / columns}%`,
                width: `calc(${100 / columns}% - ${columns > 1 ? 4 : 0}px)`,
              }}
              button={{
                ...handlers(block),
                onClick: () => {
                  if (!endedDrag()) onOpen(block);
                },
              }}
            />
          );
        })}
        {showNow && (
          <div className={`hf-now ${styles.now}`} style={{ top: y(now) }} data-now aria-hidden="true">
            <span className="hf-mono">{toClock(now)}</span>
          </div>
        )}
        {!blocks.length && (
          <div
            className={styles.empty}
            style={{ top: Math.max(20, Math.min(y(emptyFrom) + 24, height - 240)) }}
          >
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

function TimelineBlock({
  block,
  start,
  isDragged,
  style,
  button,
}: {
  block: Block;
  start: number;
  isDragged: boolean;
  style: React.CSSProperties;
  button: React.ComponentProps<"button">;
}) {
  const { allAreas } = useAppData();
  const length = block.plan_end - block.plan_start;
  const area = allAreas.find(({ id }) => id === block.area_id)?.name;
  const height = Math.max(15, (length * HOUR_HEIGHT) / 60 - 3);
  const isTiny = height < 22;
  const lineHeight = isTiny ? 15 : 20;
  // One line sits in the middle of a short block, inside its 1.5px outline.
  const paddingTop = height < 44 ? Math.max(0, (height - lineHeight) / 2 - 1.5) : 7;

  return (
    <div
      className={`hf-block hf-planned ${isTiny ? "hf-block-tiny" : ""} ${isDragged ? styles.dragged : ""}`}
      style={{ ...style, height, right: "auto" }}
    >
      <div className={`hf-block-text ${styles.text}`} style={{ paddingTop }} aria-hidden="true">
        <div className="hf-row">
          <b>{block.name}</b>
          {area && <span className="hf-small">{area}</span>}
          {isDragged && height < 48 && (
            <span className="hf-mono hf-end">{toClock(start)}</span>
          )}
        </div>
        {height >= 48 && (
          <div className="hf-mono hf-block-times">
            {toClock(start)}–{toClock(start + length)}
          </div>
        )}
      </div>
      <button
        type="button"
        className={`hf-block-open ${styles.open}`}
        aria-label={[
          block.name,
          area,
          `${toClock(block.plan_start)} to ${toClock(block.plan_end)}`,
          "planned",
        ]
          .filter(Boolean)
          .join(", ")}
        {...button}
      />
    </div>
  );
}
