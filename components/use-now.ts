"use client";

import { useSyncExternalStore } from "react";
import { now } from "@/lib/clock";

const MINUTE = 60_000;

function subscribe(onChange: () => void) {
  // Browsers slow timers down in the background, so also look on coming back.
  const timer = setInterval(onChange, 1000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

const currentMinute = () => Math.floor(now() / MINUTE);

/** The time now, to the minute. Whoever uses it is drawn again every minute. */
export function useNow() {
  const minute = useSyncExternalStore(subscribe, currentMinute, () => 0);
  return new Date(minute * MINUTE);
}

const currentSecond = () => Math.floor(now() / 1000);

/** The same to the second, in milliseconds. Only for a running stopwatch. */
export function useNowInSeconds() {
  return useSyncExternalStore(subscribe, currentSecond, () => 0) * 1000;
}
