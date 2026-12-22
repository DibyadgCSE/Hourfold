"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

export type Profile = {
  /** Minutes after midnight. */
  day_start: number;
  day_end: number;
  /** 1 is Monday, 0 is Sunday, 6 is Saturday. */
  week_starts_on: 0 | 1 | 6;
  time_zone: string;
};

export type Area = {
  id: string;
  name: string;
  position: number;
  /** Set once the person removes the area. Older blocks keep its name. */
  archived_at: string | null;
};

export type PersonData = {
  /** Null until the first-day setup is finished. */
  profile: Profile | null;
  /** Removed areas too, because older blocks still name them. */
  areas: Area[];
};

export async function loadPersonData(): Promise<PersonData> {
  const [profile, areas] = await Promise.all([
    supabase()
      .from("profiles")
      .select("day_start, day_end, week_starts_on, time_zone")
      .maybeSingle<Profile>()
      .throwOnError(),
    supabase()
      .from("areas")
      .select("id, name, position, archived_at")
      .is("deleted_at", null)
      .order("position")
      .order("created_at")
      .overrideTypes<Area[], { merge: false }>()
      .throwOnError(),
  ]);
  return { profile: profile.data, areas: areas.data };
}

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "loaded"; data: PersonData };

/** Loads what every screen needs, for the person who is signed in. */
export function usePersonData(userId: string | null) {
  const [state, setState] = useState<LoadState & { userId: string | null }>({
    status: "loading",
    userId: null,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    loadPersonData().then(
      (data) => current && setState({ status: "loaded", data, userId }),
      () => current && setState({ status: "failed", userId }),
    );
    return () => {
      current = false;
    };
  }, [userId, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading", userId: null });
    setAttempt((n) => n + 1);
  }, []);

  // Never show one person's data to the next person who signs in here.
  const own: LoadState = state.userId === userId ? state : { status: "loading" };
  return { ...own, retry };
}
