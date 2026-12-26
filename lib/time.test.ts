import { describe, expect, it } from "vitest";
import { duration, endAfter, fromClock, fromEndClock, readTyped, toClock, toEndField, toField } from "./time";

describe("clock times", () => {
  it.each([
    [0, "00:00"],
    [540, "09:00"],
    [1439, "23:59"],
  ])("%i minutes is %s", (minutes, clock) => {
    expect(toClock(minutes)).toBe(clock);
    expect(fromClock(clock)).toBe(minutes);
  });

  it.each(["", "9:00", "24:30", "25:00", "12:60", "nine"])("refuses %j", (value) => {
    expect(fromClock(value)).toBeNull();
    expect(fromEndClock(value)).toBeNull();
  });

  it.each([
    ["9", "09:00"],
    ["9:", "09:00"],
    ["930", "09:30"],
    ["0930", "09:30"],
    ["9:30", "09:30"],
    ["13.10", "13:10"],
    ["0", "00:00"],
  ])("reads %j as it was typed", (typed, clock) => {
    expect(readTyped(typed)).toBe(clock);
  });

  it.each(["", ":", ":30", "1:5", "2400", "1260", "1 pm"])("cannot read %j", (typed) => {
    expect(readTyped(typed)).toBeNull();
  });

  it("reads midnight at the end of the day, when something ends", () => {
    expect(fromClock("24:00")).toBeNull();
    expect(fromEndClock("24:00")).toBe(1440);
    expect(["24", "2400", "0", "00:00"].map((typed) => readTyped(typed, true))).toEqual(
      Array(4).fill("24:00"),
    );
    expect(readTyped("2430", true)).toBeNull();
    expect(toEndField(1440)).toBe("24:00");
    expect(toEndField(0)).toBe("24:00");
    expect(toEndField(1320)).toBe("22:00");
    expect(fromClock("00:00")).toBe(0);
    expect(fromEndClock("00:00")).toBe(1440);
    expect(fromEndClock("22:00")).toBe(1320);
    expect(toField(1440)).toBe("00:00");
    expect(toClock(1440)).toBe("24:00");
  });

  it("takes an early end as on the next day, within reason", () => {
    expect(endAfter(1290, 1320)).toBe(1320);
    expect(endAfter(1290, 60)).toBe(1500);
    expect(endAfter(1290, 1440)).toBe(1440);
    expect(endAfter(1200, 480)).toBe(1920);
    expect(endAfter(1200, 481)).toBeNull();
    expect(endAfter(600, 540)).toBeNull();
    expect(toEndField(1500)).toBe("01:00");
  });

  it("writes durations", () => {
    expect([35, 60, 105, 120, 0].map(duration)).toEqual([
      "35m",
      "1h",
      "1h 45m",
      "2h",
      "0m",
    ]);
  });
});
