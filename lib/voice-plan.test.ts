import { describe, expect, it } from "vitest";
import type { HeardBlock } from "../supabase/functions/plan-by-voice/reply";
import { noRows, type BlockRow, type Rows } from "./day-rows";
import {
  clashOf,
  draftFrom,
  firstMinute,
  freeTimes,
  isOver,
  nextFree,
  plansAround,
  type Draft,
} from "./voice-plan";

const today = "2026-12-28";
const tomorrow = "2026-12-29";
const now = { today, minute: 860 };

const heard = (change: Partial<HeardBlock> = {}): HeardBlock => ({
  name: "Gym",
  date: tomorrow,
  start: "18:00",
  end: "19:00",
  minutes: 60,
  lengthGiven: true,
  ...change,
});
const read = (change?: Partial<HeardBlock>) => {
  const { day, time, length, isGuessed } = draftFrom(heard(change), now);
  return [day, time && [time.start, time.end], length, isGuessed];
};

describe("draftFrom", () => {
  it("takes over what was said", () => {
    expect(read()).toEqual([tomorrow, [1080, 1140], 60, false]);
    expect(read({ end: null, minutes: 45 })).toEqual([tomorrow, [1080, 1125], 45, false]);
  });
  it("says when the length is a guess", () => {
    expect(read({ lengthGiven: false })[3]).toBe(true);
    expect(read({ lengthGiven: false, end: null, minutes: null })).toEqual([
      tomorrow, [1080, 1140], 60, true,
    ]);
    // Two times were said after all.
    expect(read({ lengthGiven: false, end: "20:00" })[3]).toBe(false);
  });
  it("goes on past midnight, but not for longer than a night", () => {
    expect(read({ start: "23:00", end: "01:00" })[1]).toEqual([1380, 1500]);
    expect(read({ start: "23:00", end: "24:00" })[1]).toEqual([1380, 1440]);
    expect(read({ start: "20:00", end: null, minutes: 1200 })[1]).toEqual([1200, 1440]);
    // The end cannot be right, so the length counts.
    expect(read({ start: "18:00", end: "17:00" })[1]).toEqual([1080, 1140]);
  });
  it("leaves the time open when none was said", () => {
    expect(read({ start: null, end: null, minutes: 30 })).toEqual([tomorrow, null, 30, false]);
  });
  it("picks today, or tomorrow once that time has passed", () => {
    expect(read({ date: null })[0]).toBe(today);
    expect(read({ date: null, start: "09:00", end: "10:00" })[0]).toBe(tomorrow);
    expect(read({ date: null, start: null, end: null })[0]).toBe(today);
    expect(read({ date: "2026-02-31" })[0]).toBe(today);
  });
});

const block = (day: string, name: string, plan_start: number | null, plan_end: number | null, more = {}) =>
  ({ id: `${day} ${name}`, day, name, plan_start, plan_end, skipped: false, deleted_at: null, ...more }) as BlockRow;
const rowsWith = (...blocks: BlockRow[]): Rows => ({
  ...noRows,
  blocks: Object.fromEntries(blocks.map((row) => [row.id, row])),
});
const draft = (day: string, start: number, end: number): Draft => ({
  id: "draft", name: "Draft", day, time: { start, end }, length: end - start, isGuessed: false,
});

describe("finding a time", () => {
  const plans = plansAround(
    tomorrow,
    rowsWith(
      block(today, "Late film", 1320, 1500),
      block(today, "Lunch", 780, 840),
      block(tomorrow, "Class", 540, 660),
      block(tomorrow, "Skipped", 700, 760, { skipped: true }),
      block(tomorrow, "Deleted", 700, 760, { deleted_at: "2026-12-28" }),
      block(tomorrow, "Unplanned", null, null),
      block("2026-12-30", "Trip", 0, 600),
    ),
    [draft(tomorrow, 840, 900)],
  );

  it("sees clashes, also across midnight", () => {
    expect(clashOf({ start: 30, end: 90 }, plans)?.name).toBe("Late film");
    expect(clashOf({ start: 1400, end: 1500 }, plans)?.name).toBe("Trip");
    expect(clashOf({ start: 600, end: 900 }, plans)?.name).toBe("Class");
    expect(clashOf({ start: 870, end: 930 }, plans)?.name).toBe("Draft");
    expect(clashOf({ start: 660, end: 840 }, plans)).toBeNull();
    expect(clashOf({ start: 60, end: 540 }, plans)).toBeNull();
  });

  it("finds the next free time on a quarter", () => {
    expect(nextFree(541, 60, plans)).toBe(660);
    expect(nextFree(787, 60, plans)).toBe(900);
    expect(nextFree(1400, 60, plans)).toBeNull();
  });

  it("offers up to three times, never in the past", () => {
    expect(freeTimes(tomorrow, 30, plans, now)).toEqual([480, 660, 780]);
    expect(freeTimes(today, 60, [], now)).toEqual([870, 990, 1110]);
    expect(freeTimes(today, 60, [], { today, minute: 1390 })).toEqual([]);
    expect(freeTimes("2026-12-27", 60, [], now)).toEqual([]);
    expect(firstMinute(today, { today, minute: 100 })).toBe(480);
  });

  it("knows what is over", () => {
    expect(isOver(draft(today, 800, 860), now)).toBe(true);
    expect(isOver(draft(today, 800, 870), now)).toBe(false);
    expect(isOver(draft("2026-12-27", 1380, 1500), now)).toBe(true);
  });
});
