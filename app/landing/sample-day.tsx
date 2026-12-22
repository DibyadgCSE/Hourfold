"use client";

import { useEffect, useRef, useState } from "react";
import type { Span } from "@/lib/day-plan";
import { duration, toClock } from "@/lib/time";
import styles from "./landing.module.css";

type Sample = { name: string; plan?: Span; did?: Span };

const span = (start: number, end: number): Span => ({ start, end });
const SAMPLES: Sample[] = [
  { name: "Morning walk", plan: span(510, 540), did: span(510, 545) },
  { name: "Draft chapter outline", plan: span(540, 660), did: span(545, 650) },
  { name: "Reply to emails", plan: span(660, 720) },
  { name: "Call from landlord", did: span(720, 750) },
  { name: "Lunch", plan: span(750, 780), did: span(750, 790) },
  { name: "Build homepage", plan: span(810, 900), did: span(810, 925) },
  { name: "Study statistics", plan: span(900, 960), did: span(930, 965) },
  { name: "Check references", plan: span(990, 1050), did: span(1000, 1050) },
  { name: "Dinner with family", plan: span(1110, 1170), did: span(1110, 1185) },
];
const DAY = span(8 * 60, 20 * 60);
/** Where the sample day comes to rest. */
const REST_AT = 14 * 60 + 20;
const PLAY_FOR = 2200;

const HOUR_HEIGHT = 46.8;
const y = (minute: number) => ((minute - DAY.start) * HOUR_HEIGHT) / 60;
/** This late, or this early, still counts as on time in the drawing. */
const ON_TIME = 5;

const length = ({ start, end }: Span) => end - start;
/** The part of a span that is over at this time. */
const passed = ({ start, end }: Span, now: number) =>
  Math.max(0, Math.min(now, end) - start);

/** A day that someone could have had, which moves with a slider. */
export function SampleDay() {
  const [now, setNow] = useState(REST_AT);
  const isTouched = useRef(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let startedAt: number | null = null;
    const play = (time: number) => {
      if (isTouched.current) return;
      startedAt ??= time;
      const progress = Math.min(1, (time - startedAt) / PLAY_FOR);
      const eased = 1 - (1 - progress) ** 3;
      setNow(Math.round(DAY.start + (REST_AT - DAY.start) * eased));
      if (progress < 1) frame = requestAnimationFrame(play);
    };
    frame = requestAnimationFrame(play);
    return () => cancelAnimationFrame(frame);
  }, []);

  const sum = (minutes: number[]) => minutes.reduce((a, b) => a + b, 0);
  const planned = sum(SAMPLES.map(({ plan }) => (plan ? passed(plan, now) : 0)));
  const recorded = sum(SAMPLES.map(({ did }) => (did ? passed(did, now) : 0)));
  const totals = recorded
    ? `${duration(planned)} planned, ${duration(recorded)} recorded`
    : "Nothing recorded yet";
  const takeOver = () => {
    isTouched.current = true;
  };

  return (
    <section className={`hf-panel ${styles.sample}`} aria-label="A sample day to try">
      <svg className={styles.fold} width="29" height="29" aria-hidden="true">
        <path d="M0 0H29V29Z" fill="var(--blue)" />
        <path d="M.5 .5L28.5 28.5H.5Z" fill="var(--raised)" stroke="var(--axis)" />
      </svg>
      <div className={styles.sampleHead}>
        <span className={`hf-mono ${styles.clock}`}>{toClock(now)}</span>
        <span className="hf-small">{totals}</span>
      </div>
      <input
        type="range"
        className={styles.slider}
        min={DAY.start}
        max={DAY.end}
        step={5}
        value={now}
        aria-label="Time of day"
        aria-valuetext={`${toClock(now)}, ${totals}`}
        onPointerDown={takeOver}
        onKeyDown={takeOver}
        onChange={(event) => {
          takeOver();
          setNow(Number(event.target.value));
        }}
      />
      <p className="hf-small">Drag to move through a sample day</p>
      <div
        className={`hf-tl ${styles.timeline}`}
        style={{ height: y(DAY.end) + 10 }}
        aria-hidden="true"
      >
        {Array.from({ length: length(DAY) / 60 + 1 }, (_, i) => (
          <div key={i} className="hf-hour" style={{ top: i * HOUR_HEIGHT }}>
            <span className="hf-mono">{toClock(DAY.start + i * 60)}</span>
          </div>
        ))}
        <div className="hf-lane">
          {SAMPLES.map((sample) => (
            <SampleBlock key={sample.name} sample={sample} now={now} />
          ))}
          <div className={`hf-now ${styles.now}`} style={{ top: y(now) }} />
        </div>
      </div>
    </section>
  );
}

function noteOn({ plan, did }: Sample, now: number) {
  if (!did) return plan && now >= plan.end ? "did not happen" : "";
  if (now <= did.start) return "";
  if (now < did.end) return "recording";
  const over = plan ? length(did) - length(plan) : 0;
  return `${duration(length(did))}${over > 0 ? `, ${over}m over` : ""}`;
}

function SampleBlock({ sample, now }: { sample: Sample; now: number }) {
  const { name, plan, did } = sample;
  const hasStarted = did !== undefined && now > did.start;
  // What was not planned is not there until it happens.
  if (!plan && !hasStarted) return null;
  const box = plan ?? did!;
  const isLive = hasStarted && now < did.end;
  const isOver = Boolean(plan && did && now >= did.end && length(did) > length(plan));

  const height = Math.max(19, y(box.end) - y(box.start) - 3);
  const isTiny = height < 24;
  const outline = plan ? 1.5 : 0;
  const top = height < 30 ? (height - (isTiny ? 15 : 20)) / 2 - outline : 3;
  const words = (
    <div className="hf-row">
      <b>{name}</b>
      <span className={`hf-mono hf-end ${isOver ? "hf-over" : ""}`}>
        {noteOn(sample, now)}
      </span>
    </div>
  );

  // The colour keeps an even margin of 2.5px inside the outline.
  let fill = null;
  if (plan && hasStarted) {
    const room = height - 2 * outline - 5;
    const share = (minute: number) => (minute - plan.start) / length(plan);
    const end = Math.min(now, did.end);
    const from = did.start - plan.start <= ON_TIME ? 0 : share(did.start);
    const isToTheEnd = end >= plan.end || (!isLive && plan.end - end <= ON_TIME);
    const fillHeight = Math.max(3, ((isToTheEnd ? 1 : share(end)) - from) * room);
    const fillTop = 2.5 + Math.min(from * room, room - fillHeight);
    fill = (
      <div
        className={`hf-fill ${isLive ? "hf-fill-now" : ""}`}
        style={{ top: fillTop, height: fillHeight }}
      >
        {/* The same words in white, cut off where the colour ends. */}
        {isLive && (
          <div
            className="hf-block-text"
            style={{ top: -fillTop, height: height - 3, paddingTop: top }}
          >
            {words}
          </div>
        )}
      </div>
    );
  }

  const look = plan ? "hf-planned" : isLive ? "hf-live" : "hf-unplanned";
  return (
    <div
      className={`hf-block ${look} ${isTiny ? "hf-block-tiny" : ""}`}
      style={{ top: y(box.start) + 1, height }}
    >
      {!isLive && fill}
      <div className="hf-block-text" style={{ paddingTop: top }}>
        {words}
      </div>
      {isLive && fill}
    </div>
  );
}
