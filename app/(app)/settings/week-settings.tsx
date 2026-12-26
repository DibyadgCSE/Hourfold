"use client";

import { useId } from "react";
import type { Profile } from "@/lib/person-data";
import { supabase } from "@/lib/supabase";
import { useAppData } from "../app-data";
import { useSave } from "../use-save";
import styles from "./settings.module.css";

const weekStarts = [
  { value: 1, label: "Monday" },
  { value: 0, label: "Sunday" },
  { value: 6, label: "Saturday" },
] as const;

export function WeekSettings() {
  const { user, profile, setProfile } = useAppData();
  const save = useSave();
  const weekId = useId();

  async function change(next: Partial<Profile>, message = "Settings saved") {
    const before = Object.fromEntries(
      Object.keys(next).map((key) => [key, profile[key as keyof Profile]]),
    ) as Partial<Profile>;
    setProfile((current) => ({ ...current, ...next }));
    await save({
      request: () =>
        supabase().from("profiles").update(next).eq("user_id", user.id),
      rollBack: () => setProfile((current) => ({ ...current, ...before })),
      saved: message,
      undo: () => restore(before),
    });
  }

  async function restore(before: Partial<Profile>) {
    let replaced: Profile | undefined;
    setProfile((current) => {
      replaced = current;
      return { ...current, ...before };
    });
    await save({
      request: () =>
        supabase().from("profiles").update(before).eq("user_id", user.id),
      rollBack: () => replaced && setProfile(replaced),
      saved: "Settings changed back",
    });
  }

  return (
    <section className={styles.day}>
      <h2 className="hf-h2">Your week</h2>
      <div className="hf-field">
        <label htmlFor={weekId}>Week starts on</label>
        <select
          id={weekId}
          value={profile.week_starts_on}
          onChange={(event) =>
            change({
              week_starts_on: Number(event.target.value) as Profile["week_starts_on"],
            })
          }
        >
          {weekStarts.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
