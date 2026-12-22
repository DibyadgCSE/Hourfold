import { describe, expect, it } from "vitest";
import {
  momentAt,
  momentsBetween,
  nextTime,
  partOn,
  stopwatch,
  wallClock,
} from "./moments";

const DHAKA = "Asia/Dhaka";
const BERLIN = "Europe/Berlin";
const DAY = "2026-12-22";
const now = Date.parse("2026-12-22T08:20:30Z"); // 14:20:30 in Dhaka

const recorded = (started_at: string, ended_at: string | null, time_zone = DHAKA) => ({
  started_at,
  ended_at,
  time_zone,
});

describe("wall clocks", () => {
  it("reads the date and time where the recording was made", () => {
    const moment = Date.parse("2026-12-22T18:30:00Z");
    expect(wallClock(moment, DHAKA)).toEqual({ day: "2026-12-23", minute: 30 });
    expect(wallClock(moment, BERLIN)).toEqual({ day: DAY, minute: 19 * 60 + 30 });
    expect(wallClock(Date.parse("2026-12-22T18:00:00Z"), DHAKA).minute).toBe(0);
  });

  it("goes back to the same moment", () => {
    expect(momentAt(DAY, 860, DHAKA)).toBe(Date.parse("2026-12-22T08:20:00Z"));
    expect(momentAt(DAY, 1440, DHAKA)).toBe(Date.parse("2026-12-22T18:00:00Z"));
    // Clocks went forward at 02:00 on 29 March and back at 03:00 on 25 October.
    expect(momentAt("2026-03-29", 0, BERLIN)).toBe(Date.parse("2026-03-28T23:00:00Z"));
    expect(momentAt("2026-03-29", 240, BERLIN)).toBe(Date.parse("2026-03-29T02:00:00Z"));
    expect(momentAt("2026-10-25", 240, BERLIN)).toBe(Date.parse("2026-10-25T03:00:00Z"));
  });
});

describe("partOn", () => {
  it("gives the times on the clock and the time that passed", () => {
    const recording = recorded("2026-12-22T03:05:40Z", "2026-12-22T04:50:10Z");
    expect(partOn(DAY, recording, now)).toEqual({
      start: 545,
      end: 650,
      minutes: 104.5,
      isLive: false,
    });
    expect(partOn("2026-12-21", recording, now)).toBeNull();
    expect(partOn("2026-12-23", recording, now)).toBeNull();
  });

  it("splits a recording at midnight", () => {
    const recording = recorded("2026-12-21T17:30:00Z", "2026-12-21T18:45:00Z");
    expect(partOn("2026-12-21", recording, now)).toMatchObject({
      start: 1410,
      end: 1440,
      minutes: 30,
    });
    expect(partOn(DAY, recording, now)).toMatchObject({ start: 0, end: 45, minutes: 45 });
  });

  it("leaves nothing on the next day when it ends at midnight", () => {
    const recording = recorded("2026-12-21T17:30:00Z", "2026-12-21T18:00:00Z");
    expect(partOn("2026-12-21", recording, now)).toMatchObject({ end: 1440, minutes: 30 });
    expect(partOn(DAY, recording, now)).toBeNull();
  });

  it("lets a running timer end now", () => {
    const recording = recorded("2026-12-22T08:20:30Z", null);
    expect(partOn(DAY, recording, now)).toEqual({
      start: 860,
      end: 861,
      minutes: 0,
      isLive: true,
    });
    const old = recorded("2026-12-21T17:30:00Z", null);
    expect(partOn("2026-12-21", old, now)).toMatchObject({ end: 1440, isLive: false });
    expect(partOn(DAY, old, now)).toMatchObject({ start: 0, end: 860, isLive: true });
  });

  it("counts real time when the clocks change", () => {
    const spring = recorded("2026-03-29T00:30:00Z", "2026-03-29T01:30:00Z", BERLIN);
    expect(partOn("2026-03-29", spring, now)).toMatchObject({
      start: 90,
      end: 210,
      minutes: 60,
    });
    const autumn = recorded("2026-10-25T00:30:00Z", "2026-10-25T01:15:00Z", BERLIN);
    expect(partOn("2026-10-25", autumn, now)).toMatchObject({
      start: 150,
      end: 151,
      minutes: 45,
    });
  });
});

describe("times from a form", () => {
  it("takes an early end as after midnight, within reason", () => {
    expect(momentsBetween(DAY, 1410, 45, DHAKA)).toEqual({
      start: Date.parse("2026-12-22T17:30:00Z"),
      end: Date.parse("2026-12-22T18:45:00Z"),
    });
    expect(momentsBetween(DAY, 600, 540, DHAKA)).toBeNull();
    expect(momentsBetween(DAY, 600, 600, DHAKA)).toBeNull();
    expect(momentsBetween(DAY, 1380, 1440, DHAKA)?.end).toBe(
      Date.parse("2026-12-22T18:00:00Z"),
    );
  });

  it("finds when a forgotten timer should have stopped", () => {
    const start = Date.parse("2026-12-21T15:30:00Z"); // 21:30
    expect(nextTime(start, 1350, DHAKA)).toBe(Date.parse("2026-12-21T16:30:00Z"));
    expect(nextTime(start, 60, DHAKA)).toBe(Date.parse("2026-12-21T19:00:00Z"));
  });
});

it("shows a stopwatch", () => {
  expect(stopwatch(3_001_900)).toBe("0:50:01");
  expect(stopwatch(36_000_000)).toBe("10:00:00");
  expect(stopwatch(-5)).toBe("0:00:00");
});
