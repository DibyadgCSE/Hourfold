"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useState } from "react";
import type { Area, PersonData, Profile } from "@/lib/person-data";

type AppData = {
  user: User;
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile>>;
  areas: Area[];
  setAreas: React.Dispatch<React.SetStateAction<Area[]>>;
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
  const [areas, setAreas] = useState(loaded.areas);
  return (
    <AppDataContext.Provider value={{ user, profile, setProfile, areas, setAreas }}>
      {children}
    </AppDataContext.Provider>
  );
}
