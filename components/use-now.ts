"use client";

import { useSyncExternalStore } from "react";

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

const currentMinute = () => Math.floor(Date.now() / MINUTE);

/** The time now, to the minute. Whoever uses it is drawn again every minute. */
export function useNow() {
  const minute = useSyncExternalStore(subscribe, currentMinute, () => 0);
  return new Date(minute * MINUTE);
}
