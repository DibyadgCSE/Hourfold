import { describe, expect, it } from "vitest";
import { duration, fromClock, fromEndClock, toClock, toField } from "./time";

describe("clock times", () => {
  it.each([
    [0, "00:00"],
    [540, "09:00"],
    [1439, "23:59"],
  ])("%i minutes is %s", (minutes, clock) => {
    expect(toClock(minutes)).toBe(clock);
    expect(fromClock(clock)).toBe(minutes);
  });

  it.each(["", "9:00", "24:00", "nine"])("refuses %j", (value) => {
    expect(fromClock(value)).toBeNull();
    expect(fromEndClock(value)).toBeNull();
  });

  it("reads 00:00 as midnight at the end of the day, when something ends", () => {
    expect(fromClock("00:00")).toBe(0);
    expect(fromEndClock("00:00")).toBe(1440);
    expect(fromEndClock("22:00")).toBe(1320);
    expect(toField(1440)).toBe("00:00");
    expect(toClock(1440)).toBe("24:00");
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
