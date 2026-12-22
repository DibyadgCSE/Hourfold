"use client";

import { useSyncExternalStore } from "react";
import { toClock } from "@/lib/time";

let lostAt: string | null = null;

function clockNow() {
  const now = new Date();
  return toClock(now.getHours() * 60 + now.getMinutes());
}

function subscribe(onChange: () => void) {
  addEventListener("online", onChange);
  addEventListener("offline", onChange);
  return () => {
    removeEventListener("online", onChange);
    removeEventListener("offline", onChange);
  };
}

function read() {
  if (navigator.onLine) lostAt = null;
  else lostAt ??= clockNow();
  return lostAt;
}

/** Stays at the top until the connection is back. */
export function OfflineNotice() {
  const since = useSyncExternalStore(subscribe, read, () => null);
  if (!since) return null;
  return (
    <div
      className="hf-notice hf-notice-bad hf-notice-row"
      role="status"
      data-offline-notice
      style={{ position: "sticky", top: 0, zIndex: 9 }}
    >
      <div>
        <b>No connection since {since}</b>
        <div>You can look around, but changes will not save.</div>
      </div>
    </div>
  );
}
