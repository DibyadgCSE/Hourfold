"use client";

import { useSyncExternalStore } from "react";

/**
 * A Stop that was pressed without a connection. It waits on this device, also
 * when the page is closed, and is saved once the connection is back.
 */
export type HeldStop = {
  userId: string;
  recordingId: string;
  name: string;
  endedAt: string;
};

const KEY = "hourfold-held-stop";
const listeners = new Set<() => void>();
let text: string | null | undefined;
let parsed: HeldStop | null = null;

export function readHeldStop(): HeldStop | null {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // Some browsers block storage. The Stop then waits only while this is open.
    stored = text ?? null;
  }
  // The same object for the same words, so React sees no change.
  if (stored !== text) {
    text = stored;
    try {
      parsed = stored ? (JSON.parse(stored) as HeldStop) : null;
    } catch {
      parsed = null;
    }
  }
  return parsed;
}

export function holdStop(stop: HeldStop | null) {
  const next = stop && JSON.stringify(stop);
  try {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
  } catch {
    text = next;
    parsed = stop;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", listener);
  };
}

export const useHeldStop = () => useSyncExternalStore(subscribe, readHeldStop, () => null);
