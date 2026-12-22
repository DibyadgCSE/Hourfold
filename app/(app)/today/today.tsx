"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import { toClock } from "@/lib/time";
import { useAppData } from "../app-data";
import { ComingSoon } from "../coming-soon";
import styles from "./today.module.css";

export function Today() {
  const { profile } = useAppData();
  // Rendered only in the browser, after the person's data has loaded.
  const now = new Date();
  const weekday = now.toLocaleDateString("en-GB", { weekday: "long" });
  const day = now.toLocaleDateString("en-GB", { day: "numeric", month: "long" });

  return (
    <>
      <header className="hf-row">
        <div style={{ flex: 1 }}>
          <h1 className="page-title" tabIndex={-1}>
            {weekday}, {day}
          </h1>
          <p className="time hf-lead">
            {toClock(profile.day_start)}–{toClock(profile.day_end)}
          </p>
        </div>
        <Link
          className={`hf-btn hf-btn-icon ${styles.settings}`}
          href="/settings"
          aria-label="Settings"
        >
          <Icon name="settings" />
        </Link>
      </header>
      <ComingSoon text="Your account works. Planning blocks on a timeline comes here next." />
    </>
  );
}
