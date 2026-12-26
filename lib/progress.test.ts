import { describe, expect, it } from "vitest";
import type { Entry } from "./day-view";
import { progressOf } from "./progress";

/** A block with this long a plan, and this many minutes recorded on it. */
const entry = (planned: number | null, minutes = 0, isRunning = false) => {
  const plan = planned === null ? null : { start: 540, end: 540 + planned };
  return {
    plan,
    wholePlan: plan,
    minutes,
    recordings: minutes || isRunning ? [{}] : [],
    isRunning,
  } as Entry;
};

describe("progressOf", () => {
  it("says how much of the plan was done", () => {
    expect(progressOf([entry(60, 60), entry(120, 30), entry(60)])).toEqual({
      planned: 240,
      done: 90,
      percent: 37,
      blocks: 3,
      finished: 2,
    });
  });

  it("does not let extra or unplanned time make up for a plan", () => {
    expect(progressOf([entry(60, 180), entry(60), entry(null, 90)])).toMatchObject({
      planned: 120,
      done: 60,
      percent: 50,
      blocks: 2,
    });
  });

  it("counts a running timer, but not as finished", () => {
    expect(progressOf([entry(60, 20.9, true)])).toMatchObject({ done: 20, finished: 0 });
    expect(progressOf([entry(60, 59.5, true)])).toMatchObject({ done: 59, percent: 98 });
  });

  it("reaches 100 only when nothing is left", () => {
    expect(progressOf([entry(60, 57.5)])).toMatchObject({ done: 60, percent: 100 });
    expect(progressOf([entry(600, 600), entry(5)])).toMatchObject({ percent: 99 });
  });

  it("splits a plan over midnight between its two days", () => {
    // 21:30 to 01:00.
    const wholePlan = { start: 1290, end: 1500 };
    const evening = (minutes: number) => ({
      ...entry(150, minutes),
      plan: { start: 1290, end: 1440 },
      wholePlan,
    });
    const night = (minutes: number) => ({
      ...entry(60, minutes),
      plan: { start: 0, end: 60 },
      wholePlan,
    });
    const doneIn = (minutes: number) => [
      progressOf([evening(minutes)]).done,
      progressOf([night(minutes)]).done,
      progressOf([evening(minutes), night(minutes)]).done,
    ];
    expect(doneIn(120)).toEqual([120, 0, 120]);
    expect(doneIn(180)).toEqual([150, 30, 180]);
    expect(doneIn(208)).toEqual([150, 60, 210]);
    expect(doneIn(300)).toEqual([150, 60, 210]);
  });

  it("works on a day without a plan", () => {
    expect(progressOf([])).toEqual({
      planned: 0,
      done: 0,
      percent: 0,
      blocks: 0,
      finished: 0,
    });
  });
});
