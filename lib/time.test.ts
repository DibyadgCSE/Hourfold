import { describe, expect, it } from "vitest";
import { fromClock, toClock } from "./time";

describe("clock times", () => {
  it.each([
    [0, "00:00"],
    [540, "09:00"],
    [1439, "23:59"],
  ])("%i minutes is %s", (minutes, clock) => {
    expect(toClock(minutes)).toBe(clock);
    expect(fromClock(clock)).toBe(minutes);
  });

  it("shows the end of the day as 24:00", () => {
    expect(toClock(1440)).toBe("24:00");
  });

  it.each(["", "9:00", "24:00", "nine"])("refuses %j", (value) => {
    expect(fromClock(value)).toBeNull();
  });
});
