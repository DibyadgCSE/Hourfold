import { describe, expect, it } from "vitest";
import {
  covered,
  freeHour,
  hoursShown,
  lengthOf,
  placeSideBySide,
  slotAt,
  snapStart,
  timeLeft,
} from "./day-plan";

const span = (start: number, end: number) => ({ start, end });
const day = span(480, 1320); // 08:00 to 22:00

describe("covered", () => {
  it("counts overlapping plans once", () => {
    const plans = [span(600, 720), span(540, 660), span(560, 580)];
    expect(covered(plans, 0, 1440)).toBe(180);
    expect(lengthOf(plans)).toBe(260);
  });

  it("only counts what lies inside the limits", () => {
    expect(covered([span(400, 500), span(1300, 1440)], 480, 1320)).toBe(40);
    expect(covered([span(100, 200)], 480, 1320)).toBe(0);
  });
});

describe("timeLeft", () => {
  it("counts to the end of the person's day, not to midnight", () => {
    expect(timeLeft(860, day, [span(840, 900), span(960, 1140)])).toMatchObject({
      main: "7h 40m left today",
      detail: "3h 40m planned, 4h free",
    });
  });

  it("says when nothing is planned or no time is free", () => {
    expect(timeLeft(860, day, []).detail).toBe("Nothing else planned");
    expect(timeLeft(1200, day, [span(1080, 1380)]).detail).toBe(
      "2h planned, no free time",
    );
  });

  it("covers the time before and after the day", () => {
    expect(timeLeft(440, day, [span(480, 840)])).toEqual({
      passed: 0,
      main: "Your day starts in 40m",
      detail: "14h long, 6h planned",
    });
    expect(timeLeft(440, day, []).detail).toBe("14h long, nothing planned yet");
    expect(timeLeft(1320, day, [])).toEqual({
      passed: 1,
      main: "Your day is over",
      detail: "It ended at 22:00",
    });
  });
});

describe("freeHour", () => {
  it("skips over plans until a whole hour is free", () => {
    const plans = [span(660, 720), span(480, 540), span(570, 600)];
    expect(freeHour(480, plans)).toEqual(span(600, 660));
    expect(freeHour(480, [])).toEqual(span(480, 540));
  });

  it("suggests the last hour when the day is full", () => {
    expect(freeHour(480, [span(480, 1400)])).toEqual(span(1380, 1440));
    expect(freeHour(1430, [])).toEqual(span(1380, 1440));
  });
});

describe("hoursShown", () => {
  it("stretches for blocks outside the person's day", () => {
    expect(hoursShown(day, [])).toEqual({ first: 8, last: 22 });
    expect(hoursShown(span(450, 1350), [])).toEqual({ first: 7, last: 23 });
    expect(hoursShown(day, [span(390, 420), span(1350, 1440)])).toEqual({
      first: 6,
      last: 24,
    });
  });
});

describe("placeSideBySide", () => {
  const columns = (spans: ReturnType<typeof span>[]) =>
    placeSideBySide(spans).map(({ span, column, columns }) => [
      span.start,
      column,
      columns,
    ]);

  it("keeps the full width for blocks that only touch", () => {
    expect(columns([span(600, 660), span(540, 600)])).toEqual([
      [540, 0, 1],
      [600, 0, 1],
    ]);
  });

  it("shares the width between blocks that overlap", () => {
    expect(columns([span(540, 660), span(600, 700), span(660, 720), span(720, 780)])).toEqual([
      [540, 0, 2],
      [600, 1, 2],
      [660, 0, 2],
      [720, 0, 1],
    ]);
  });

  it("leaves room for blocks too short to draw at their real height", () => {
    expect(columns([span(540, 545), span(546, 600)])).toEqual([
      [540, 0, 2],
      [546, 1, 2],
    ]);
  });

  it("copes with an empty day", () => {
    expect(placeSideBySide([])).toEqual([]);
  });
});

describe("snapStart", () => {
  it("lands on quarters of an hour and stays inside the day", () => {
    const all = span(0, 1440);
    expect(snapStart(547, 60, all)).toBe(540);
    expect(snapStart(548, 60, all)).toBe(555);
    expect(snapStart(-30, 60, all)).toBe(0);
    expect(snapStart(1430, 60, all)).toBe(1380);
    expect(snapStart(400, 60, day)).toBe(480);
  });
});

describe("slotAt", () => {
  it("suggests the half hour that was clicked, for an hour", () => {
    expect(slotAt(619, [])).toEqual(span(600, 660));
    expect(slotAt(1425, [])).toEqual(span(1410, 1440));
  });

  it("stays between the blocks around it", () => {
    expect(slotAt(619, [span(540, 610), span(645, 700)])).toEqual(span(610, 645));
  });
});
