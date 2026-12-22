"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useMemo, useState } from "react";
import type { Area, PersonData, Profile } from "@/lib/person-data";

type AppData = {
  user: User;
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile>>;
  /** The areas to choose from. */
  areas: Area[];
  /** The same and the removed ones, for blocks that still name them. */
  allAreas: Area[];
  setAllAreas: React.Dispatch<React.SetStateAction<Area[]>>;
};

const AppDataContext = createContext<AppData | null>(null);

/** What is loaded for the person who is signed in. Only inside the app. */
export function useAppData() {
  const data = useContext(AppDataContext);
  if (!data) throw new Error("useAppData needs AppDataProvider around it");
  return data;
}

export function AppDataProvider({
  user,
  loaded,
  children,
}: {
  user: User;
  loaded: PersonData & { profile: Profile };
  children: React.ReactNode;
}) {
  const [profile, setProfile] = useState(loaded.profile);
  const [allAreas, setAllAreas] = useState(loaded.areas);
  const areas = useMemo(
    () => allAreas.filter((area) => area.archived_at === null),
    [allAreas],
  );
  return (
    <AppDataContext.Provider
      value={{ user, profile, setProfile, areas, allAreas, setAllAreas }}
    >
      {children}
    </AppDataContext.Provider>
  );
}
