import { describe, expect, it } from "vitest";
import {
  addDays,
  dayOf,
  dayWord,
  isDay,
  longDay,
  minuteOf,
  shortDay,
  startOfWeek,
} from "./dates";

describe("days", () => {
  it("moves over months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("is not thrown off by clock changes", () => {
    // Europe moved its clocks on 29 March and 25 October 2026.
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-10-26", -2)).toBe("2026-10-24");
  });

  it("reads the date and time from the device's own clock", () => {
    const lateEvening = new Date(2026, 11, 22, 23, 59);
    expect(dayOf(lateEvening)).toBe("2026-12-22");
    expect(minuteOf(lateEvening)).toBe(1439);
    expect(dayOf(new Date(2026, 11, 23, 0, 0))).toBe("2026-12-23");
  });

  it.each([
    [1, "2026-12-21"],
    [0, "2026-12-20"],
    [6, "2026-12-19"],
  ])("finds the week when it starts on %i", (weekStartsOn, start) => {
    expect(startOfWeek("2026-12-22", weekStartsOn)).toBe(start);
    expect(startOfWeek(start, weekStartsOn)).toBe(start);
    expect(startOfWeek(addDays(start, 6), weekStartsOn)).toBe(start);
  });

  it("writes days the way the design guide does", () => {
    expect(longDay("2026-12-22")).toBe("Tuesday, 22 December");
    expect(shortDay("2026-12-22")).toBe("Tue 22 Dec");
    expect(shortDay("2026-09-01")).toBe("Tue 1 Sep");
    expect(dayWord("2026-12-22", "2026-12-22")).toBe("today");
    expect(dayWord("2026-12-23", "2026-12-22")).toBe("tomorrow");
    expect(dayWord("2026-12-24", "2026-12-22")).toBe("Thu 24 Dec");
  });

  it.each(["", null, "2026-13-01", "2026-02-30", "22-12-2026", "2026-12-22x"])(
    "refuses %j as a day",
    (value) => expect(isDay(value)).toBe(false),
  );
});
