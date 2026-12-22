"use client";

import { useId, useState } from "react";
import { Field } from "@/components/field";
import { useToast } from "@/components/toast";
import type { Profile } from "@/lib/person-data";
import { supabase } from "@/lib/supabase";
import { fromClock, fromEndClock, toField } from "@/lib/time";
import { useAppData } from "../app-data";
import { useSave } from "../use-save";
import styles from "./settings.module.css";

const weekStarts = [
  { value: 1, label: "Monday" },
  { value: 0, label: "Sunday" },
  { value: 6, label: "Saturday" },
] as const;

export function DaySettings() {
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
      <h2 className="hf-h2">Your day</h2>
      <div className="hf-row">
        <TimeField
          label="Starts at"
          minutes={profile.day_start}
          read={fromClock}
          allowed={(minutes) => minutes < profile.day_end}
          onChange={(day_start) => change({ day_start })}
        />
        <TimeField
          label="Ends at"
          minutes={profile.day_end}
          read={fromEndClock}
          allowed={(minutes) => minutes > profile.day_start}
          onChange={(day_end) => change({ day_end })}
        />
      </div>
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

/** Saves on leaving the field, because typing a time passes through others. */
function TimeField({
  label,
  minutes,
  read,
  allowed,
  onChange,
}: {
  label: string;
  minutes: number;
  read: (value: string) => number | null;
  allowed: (minutes: number) => boolean;
  onChange: (minutes: number) => void;
}) {
  const toast = useToast();
  const [typed, setTyped] = useState<string | null>(null);

  return (
    <Field
      label={label}
      type="time"
      className="hf-mono"
      value={typed ?? toField(minutes)}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={() => {
        if (typed === null) return;
        const next = read(typed);
        setTyped(null);
        if (next === null || next === minutes) return;
        if (allowed(next)) onChange(next);
        else toast("Your day needs to end after it starts. Nothing was changed.");
      }}
    />
  );
}
