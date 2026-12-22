"use client";

import { useSyncExternalStore } from "react";
import { minuteOf } from "@/lib/dates";
import { useHeldStop } from "@/lib/held-stop";
import { toClock } from "@/lib/time";

let lostAt: string | null = null;

const clockAt = (date: Date) => toClock(minuteOf(date));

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
  else lostAt ??= clockAt(new Date());
  return lostAt;
}

/** Stays at the top until the connection is back. */
export function OfflineNotice({ isRecording = false }: { isRecording?: boolean }) {
  const since = useSyncExternalStore(subscribe, read, () => null);
  const held = useHeldStop();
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
        <div>
          {held
            ? `${held.name} stopped at ${clockAt(new Date(held.endedAt))}. We will save that when you are back.`
            : `You can look around, but changes will not save.${isRecording ? " Your timer is still counting." : ""}`}
        </div>
      </div>
    </div>
  );
}
