"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNow } from "@/components/use-now";
import { useToast } from "@/components/toast";
import { compareWithServer, now } from "@/lib/clock";
import { addDays, dayOf, minuteOf, startOfWeek, type Day } from "@/lib/dates";
import {
  mergeRows,
  noRows,
  runningIn,
  undoOf,
  withChanges,
  type BlankRow,
  type BlockRow,
  type Changes,
  type RecordingRow,
  type Rows,
  type SavedRows,
} from "@/lib/day-rows";
import { entriesOn, type DayNow } from "@/lib/day-view";
import { holdStop, readHeldStop, useHeldStop } from "@/lib/held-stop";
import { loadPersonData } from "@/lib/person-data";
import { supabase } from "@/lib/supabase";
import { toClock } from "@/lib/time";
import { useAppData } from "./app-data";
import { neverArrived, NOT_CONNECTED, SAVE_FAILED } from "./use-save";

const BLOCK =
  "id, day, name, area_id, plan_start, plan_end, skipped, updated_at, deleted_at";
const RECORDING =
  "id, block_id, started_at, ended_at, time_zone, updated_at, deleted_at";
const BLANK = "id, day, from_minute, to_minute, updated_at, deleted_at";

/** The most rows Supabase sends at once. */
const PAGE = 1000;
/** A change can take a moment to become visible to others. */
const OVERLAP = 10_000;

/** Codes from save_day in the database. */
const CHANGED_SINCE = "HF001";
const DELETED = "HF002";
const OTHER_TIMER_RUNS = "23505";

const refusals: Record<string, string> = {
  [CHANGED_SINCE]: "This has changed since, so it was left as it is.",
  [DELETED]: "This block was deleted on another device.",
  [OTHER_TIMER_RUNS]: "Something else is recording now.",
};

type Problem = { words: string; wasRefused: boolean; wasOffline: boolean };

type Save = {
  changes: Changes;
  /** What to say once it is saved, and once that is undone. */
  saved: string;
  undone: string;
};

type DayStore = {
  rows: Rows;
  weeks: Partial<Record<Day, "loaded" | "failed">>;
  ensureWeek: (week: Day) => void;
  retryWeek: (week: Day) => void;
  /** Shows the change at once, and takes it back with a message if it fails. */
  save: (save: Save) => Promise<boolean>;
  /** For forms, which stay open until it is saved. Resolves to what went wrong. */
  saveForm: (save: Save) => Promise<string | null>;
  /** Without a connection, this one waits on the device. */
  stop: (recording: RecordingRow, name: string, said: string) => Promise<void>;
};

const DayStoreContext = createContext<DayStore | null>(null);

export function useDayStore() {
  const store = useContext(DayStoreContext);
  if (!store) throw new Error("useDayStore needs DayStoreProvider around it");
  return store;
}

/** Now, in the three ways the time rules need it. New every minute. */
export function useDayNow(): DayNow {
  const date = useNow();
  const moment = date.getTime();
  return useMemo(() => {
    const date = new Date(moment);
    return { moment, today: dayOf(date), minute: minuteOf(date) };
  }, [moment]);
}

// A week is loaded at a time, so moving between days is quick. Which day the
// person's own week starts on does not matter for that.
const weekOf = (day: Day) => startOfWeek(day, 1);

/** Everything on one day. Loads it when it is not here yet. */
export function useDay(day: Day) {
  const { rows, weeks, ensureWeek, retryWeek } = useDayStore();
  const dayNow = useDayNow();
  const week = weekOf(day);
  useEffect(() => ensureWeek(week), [ensureWeek, week]);
  const entries = useMemo(() => entriesOn(rows, day, dayNow), [rows, day, dayNow]);
  const blanks = useMemo(
    () =>
      Object.values(rows.blank_times)
        .filter((blank) => blank.day === day && !blank.deleted_at)
        .map(({ from_minute, to_minute }) => ({ start: from_minute, end: to_minute })),
    [rows.blank_times, day],
  );
  return {
    status: weeks[week] ?? ("loading" as const),
    entries,
    blanks,
    dayNow,
    retry: () => retryWeek(week),
  };
}

/** What is recording now, on any day. */
export function useRunning() {
  const { rows } = useDayStore();
  return useMemo(() => {
    const recording = runningIn(rows);
    const block = recording && rows.blocks[recording.block_id];
    return recording && block ? { recording, block } : null;
  }, [rows]);
}

type BlockWithRecordings = BlockRow & { recordings: RecordingRow[] };

const splitBlocks = (found: BlockWithRecordings[]): Partial<SavedRows> => ({
  blocks: found,
  recordings: found.flatMap(({ recordings }) => recordings),
});

async function fetchWeek(week: Day): Promise<Partial<SavedRows>> {
  const lastDay = addDays(week, 6);
  const [blocks, blanks] = await Promise.all([
    supabase()
      .from("blocks")
      .select(`${BLOCK}, recordings(${RECORDING})`)
      .is("deleted_at", null)
      // Recordings from the evening before can go on after midnight.
      .gte("day", addDays(week, -1))
      .lte("day", lastDay)
      .overrideTypes<BlockWithRecordings[], { merge: false }>()
      .throwOnError(),
    supabase()
      .from("blank_times")
      .select(BLANK)
      .is("deleted_at", null)
      .gte("day", week)
      .lte("day", lastDay)
      .overrideTypes<BlankRow[], { merge: false }>()
      .throwOnError(),
  ]);
  return { ...splitBlocks(blocks.data), blank_times: blanks.data };
}

/** The timer can belong to any day, so it is not part of a week. */
async function fetchRunning(): Promise<Partial<SavedRows>> {
  const { data } = await supabase()
    .from("blocks")
    .select(`${BLOCK}, recordings!inner(${RECORDING})`)
    .is("deleted_at", null)
    .is("recordings.ended_at", null)
    .is("recordings.deleted_at", null)
    .overrideTypes<BlockWithRecordings[], { merge: false }>()
    .throwOnError();
  return splitBlocks(data);
}

async function fetchServerTime() {
  const asked = Date.now();
  const { data } = await supabase().rpc("server_time").throwOnError();
  compareWithServer(data, asked, Date.now());
  return Date.parse(data);
}

/** Every row that changed after this moment, deleted ones too. */
async function fetchChangedSince(moment: number): Promise<SavedRows> {
  async function all<Row extends { updated_at: string }>(table: string, columns: string) {
    const rows: Row[] = [];
    let since = new Date(moment).toISOString();
    for (;;) {
      const { data } = await supabase()
        .from(table)
        .select(columns)
        .gte("updated_at", since)
        .order("updated_at")
        .limit(PAGE)
        .overrideTypes<Row[], { merge: false }>()
        .throwOnError();
      rows.push(...data);
      const last = data.at(-1)?.updated_at;
      if (data.length < PAGE || !last || last === since) return rows;
      since = last;
    }
  }
  const [blocks, recordings, blank_times] = await Promise.all([
    all<BlockRow>("blocks", BLOCK),
    all<RecordingRow>("recordings", RECORDING),
    all<BlankRow>("blank_times", BLANK),
  ]);
  return { blocks, recordings, blank_times };
}

async function send(
  changes: Changes,
): Promise<{ saved: SavedRows; problem: null } | { saved: null; problem: Problem }> {
  const { data, error, status } = await supabase().rpc("save_day", {
    changed_blocks: changes.blocks ?? [],
    changed_recordings: changes.recordings ?? [],
    changed_blank_times: changes.blank_times ?? [],
    stop_running_at: changes.stopRunningAt ?? null,
  });
  if (!error) return { saved: data as SavedRows, problem: null };
  const wasOffline = neverArrived({ error, status });
  const refusal = refusals[error.code];
  return {
    saved: null,
    problem: {
      words: wasOffline ? NOT_CONNECTED : (refusal ?? SAVE_FAILED),
      wasRefused: refusal !== undefined,
      wasOffline,
    },
  };
}

export function DayStoreProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const { user, setProfile, setAllAreas } = useAppData();
  const userId = user.id;

  /** What the database has, as far as this device knows. */
  const [savedRows, setSavedRows] = useState(noRows);
  const latest = useRef(noRows);
  /** Changes that are on the screen but not saved yet. */
  const [pending, setPending] = useState<{ id: number; changes: Changes }[]>([]);
  const [weeks, setWeeks] = useState<DayStore["weeks"]>({});
  const held = useHeldStop();

  const merge = useCallback((saved: Partial<SavedRows>) => {
    latest.current = mergeRows(latest.current, saved);
    setSavedRows(latest.current);
  }, []);

  // Loading

  const opening = useRef<Promise<void> | null>(null);
  const changedSince = useRef(0);
  const asked = useRef(new Set<Day>());

  const loadWeek = useCallback(
    async (week: Day) => {
      try {
        opening.current ??= Promise.all([fetchServerTime(), fetchRunning()]).then(
          ([serverTime, running]) => {
            changedSince.current = serverTime - OVERLAP;
            merge(running);
          },
        );
        const [found] = await Promise.all([fetchWeek(week), opening.current]);
        merge(found);
        setWeeks((current) => ({ ...current, [week]: "loaded" }));
      } catch {
        if (!changedSince.current) opening.current = null;
        asked.current.delete(week);
        setWeeks((current) => ({ ...current, [week]: "failed" }));
      }
    },
    [merge],
  );

  const ensureWeek = useCallback(
    (week: Day) => {
      if (asked.current.has(week)) return;
      asked.current.add(week);
      void loadWeek(week);
    },
    [loadWeek],
  );

  const retryWeek = useCallback(
    (week: Day) => {
      setWeeks((current) => ({ ...current, [week]: undefined }));
      ensureWeek(week);
    },
    [ensureWeek],
  );

  // The timer shows on every page, so this week is always needed.
  useEffect(() => ensureWeek(weekOf(dayOf(new Date(now())))), [ensureWeek]);

  // Changes from other devices

  const refreshing = useRef<"no" | "yes" | "again">("no");
  const refresh = useCallback(async () => {
    // Before the first load there is nothing to bring up to date.
    if (!changedSince.current) return;
    if (refreshing.current !== "no") {
      refreshing.current = "again";
      return;
    }
    do {
      refreshing.current = "yes";
      try {
        const [serverTime, changed, person] = await Promise.all([
          fetchServerTime(),
          fetchChangedSince(changedSince.current),
          loadPersonData(),
        ]);
        changedSince.current = serverTime - OVERLAP;
        merge(changed);
        setAllAreas(person.areas);
        if (person.profile) setProfile(person.profile);
      } catch {
        // What is on the screen stays. The next change or visit tries again.
        break;
      }
    } while ((refreshing.current as string) === "again");
    refreshing.current = "no";
  }, [merge, setAllAreas, setProfile]);

  const sendHeldStop = useCallback(async () => {
    const stop = readHeldStop();
    if (!stop || stop.userId !== userId) return;
    const { saved, problem } = await send({
      recordings: [
        { id: stop.recordingId, only_running: true, ended_at: stop.endedAt },
      ],
    });
    if (problem?.wasOffline) return;
    if (saved) merge(saved);
    // It may have been stopped or changed on another device in the meantime.
    holdStop(null);
    const time = toClock(minuteOf(new Date(stop.endedAt)));
    if (saved?.recordings.length) {
      toast(`You are back online. ${stop.name} stopped at ${time}, now saved.`);
    }
    void refresh();
  }, [merge, refresh, toast, userId]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One change often touches several rows, so wait for the last of them.
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 200);
    };
    const comeBack = () => {
      if (document.visibilityState !== "visible") return;
      void sendHeldStop();
      refreshSoon();
    };
    const channel = supabase().channel(`rows of ${userId}`);
    for (const table of ["blocks", "recordings", "blank_times", "areas", "profiles"]) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` },
        refreshSoon,
      );
    }
    channel.subscribe((status) => {
      // Also after the connection was lost for a while.
      if (status === "SUBSCRIBED") refreshSoon();
    });
    void sendHeldStop();
    document.addEventListener("visibilitychange", comeBack);
    addEventListener("online", comeBack);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", comeBack);
      removeEventListener("online", comeBack);
      void supabase().removeChannel(channel);
    };
  }, [refresh, sendHeldStop, userId]);

  // Saving

  const count = useRef(0);
  const actions = useMemo(() => {
    const isoNow = () => new Date(now()).toISOString();

    /** Shows the changes until the answer is in. */
    async function attempt(changes: Changes, atOnce: boolean) {
      // Otherwise a newer change could overtake it.
      await sendHeldStop();
      const before = latest.current;
      const id = (count.current += 1);
      if (atOnce) setPending((current) => [...current, { id, changes }]);
      const { saved, problem } = await send(changes);
      if (saved) merge(saved);
      if (atOnce) setPending((current) => current.filter((other) => other.id !== id));
      if (problem?.wasRefused) void refresh();
      return { problem, undo: saved && undoOf(before, changes, saved, isoNow()) };
    }

    const undoing = (changes: Changes | null, undone: string) =>
      changes
        ? async () => {
            const { problem } = await attempt(changes, true);
            if (!problem) toast(undone);
            else if (problem.wasRefused) toast(refusals[CHANGED_SINCE]!);
            else toast(`${problem.words} Nothing was changed.`);
          }
        : undefined;

    const actions: Pick<DayStore, "save" | "saveForm" | "stop"> = {
      async save({ changes, saved, undone }) {
        const { problem, undo } = await attempt(changes, true);
        if (problem) {
          toast(problem.wasRefused ? problem.words : `${problem.words} Nothing was changed.`);
          return false;
        }
        toast(saved, undoing(undo, undone));
        return true;
      },

      async saveForm({ changes, saved, undone }) {
        const { problem, undo } = await attempt(changes, false);
        if (problem) {
          return problem.wasRefused
            ? problem.words
            : `${problem.words} What you entered is still here.`;
        }
        toast(saved, undoing(undo, undone));
        return null;
      },

      async stop(recording, name, said) {
        // A recording has to last a moment, even when Stop comes right away.
        const endedAt = new Date(
          Math.max(now(), Date.parse(recording.started_at) + 1000),
        ).toISOString();
        const changes: Changes = {
          recordings: [{ id: recording.id, only_running: true, ended_at: endedAt }],
        };
        const { problem, undo } = await attempt(changes, true);
        if (problem?.wasOffline) {
          holdStop({ userId, recordingId: recording.id, name, endedAt });
        } else if (problem) toast(`${problem.words} Nothing was changed.`);
        else toast(said, undoing(undo, `Recording ${name} again`));
      },
    };
    return actions;
  }, [merge, refresh, sendHeldStop, toast, userId]);

  const rows = useMemo(() => {
    let shown = savedRows;
    if (held?.userId === userId && shown.recordings[held.recordingId]?.ended_at === null) {
      const stop = { id: held.recordingId, ended_at: held.endedAt };
      shown = withChanges(shown, { recordings: [stop] });
    }
    return pending.reduce((shown, { changes }) => withChanges(shown, changes), shown);
  }, [savedRows, held, pending, userId]);

  const value = useMemo(
    () => ({ rows, weeks, ensureWeek, retryWeek, ...actions }),
    [rows, weeks, ensureWeek, retryWeek, actions],
  );
  return <DayStoreContext.Provider value={value}>{children}</DayStoreContext.Provider>;
}
