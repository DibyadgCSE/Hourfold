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
import { useToast } from "@/components/toast";
import { addDays, dayOf, dayWord, startOfWeek, type Day } from "@/lib/dates";
import { supabase } from "@/lib/supabase";
import { toClock } from "@/lib/time";
import { neverArrived, NOT_CONNECTED, SAVE_FAILED } from "./use-save";

export type Block = {
  id: string;
  day: Day;
  name: string;
  area_id: string | null;
  /** Minutes after midnight. */
  plan_start: number;
  plan_end: number;
  /** Set by the database at every change, so it works as a version. */
  updated_at: string;
  deleted_at: string | null;
};

export type BlockValues = Pick<
  Block,
  "day" | "name" | "area_id" | "plan_start" | "plan_end"
>;

const COLUMNS =
  "id, day, name, area_id, plan_start, plan_end, updated_at, deleted_at";
const ALREADY_THERE = "23505";
const DELETED_ELSEWHERE = "This block was deleted on another device.";

// Blocks load a week at a time, so moving between days is quick. Which day the
// person's own week starts on does not matter for that.
const weekOf = (day: Day) => startOfWeek(day, 1);

type Blocks = {
  all: Record<string, Block>;
  weeks: Partial<Record<Day, "loaded" | "failed">>;
  ensureWeek: (week: Day) => void;
  reloadWeek: (week: Day) => void;
  /** These three resolve to what went wrong, or to null once it is saved. */
  addBlock: (id: string, values: BlockValues) => Promise<string | null>;
  changeBlock: (block: Block, values: BlockValues) => Promise<string | null>;
  deleteBlock: (block: Block) => Promise<string | null>;
  /** Shows the new time at once and takes it back if it does not save. */
  moveBlock: (block: Block, start: number) => Promise<void>;
};

const BlocksContext = createContext<Blocks | null>(null);

export function useBlocks() {
  const blocks = useContext(BlocksContext);
  if (!blocks) throw new Error("useBlocks needs BlocksProvider around it");
  return blocks;
}

/** The planned blocks of one day. Loads them when they are not here yet. */
export function useDay(day: Day) {
  const { all, weeks, ensureWeek, reloadWeek } = useBlocks();
  const week = weekOf(day);
  useEffect(() => ensureWeek(week), [ensureWeek, week]);
  const blocks = useMemo(
    () => Object.values(all).filter((block) => block.day === day),
    [all, day],
  );
  return {
    status: weeks[week] ?? ("loading" as const),
    blocks,
    retry: () => reloadWeek(week),
  };
}

export function BlocksProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [all, setAll] = useState<Blocks["all"]>({});
  const [weeks, setWeeks] = useState<Blocks["weeks"]>({});
  const asked = useRef(new Set<Day>());
  const shownWeek = useRef<Day | null>(null);
  /** Goes up whenever a save starts or ends. */
  const saves = useRef(0);
  /** The number of the newest save of each block. */
  const newest = useRef<Record<string, number>>({});

  /** Puts what the database has on the screen. */
  const show = useCallback((block: Block) => {
    setAll((current) => {
      const next = { ...current };
      if (block.deleted_at) delete next[block.id];
      else next[block.id] = block;
      return next;
    });
  }, []);

  const load = useCallback(async (week: Day) => {
    const lastDay = addDays(week, 6);
    for (;;) {
      const before = saves.current;
      const { data, error } = await supabase()
        .from("blocks")
        .select(COLUMNS)
        .is("deleted_at", null)
        .not("plan_start", "is", null)
        .gte("day", week)
        .lte("day", lastDay)
        .overrideTypes<Block[], { merge: false }>();
      if (error) {
        // Blocks that are already on the screen stay there.
        setWeeks((current) =>
          current[week] === "loaded" ? current : { ...current, [week]: "failed" },
        );
        return;
      }
      // Something was saved while this was loading, so it may be out of date.
      if (before !== saves.current) continue;
      setAll((current) => ({
        ...Object.fromEntries(
          Object.entries(current).filter(
            ([, block]) => block.day < week || block.day > lastDay,
          ),
        ),
        ...Object.fromEntries(data.map((block) => [block.id, block])),
      }));
      setWeeks((current) => ({ ...current, [week]: "loaded" }));
      return;
    }
  }, []);

  const ensureWeek = useCallback(
    (week: Day) => {
      shownWeek.current = week;
      if (asked.current.has(week)) return;
      asked.current.add(week);
      void load(week);
    },
    [load],
  );

  const reloadWeek = useCallback(
    (week: Day) => {
      setWeeks((current) => {
        const next = { ...current };
        if (next[week] === "failed") delete next[week];
        return next;
      });
      void load(week);
    },
    [load],
  );

  // Changes from another device show up when the person comes back to this one.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible" || !shownWeek.current) return;
      // Other weeks load again when they are next opened.
      asked.current = new Set([shownWeek.current]);
      void load(shownWeek.current);
    };
    document.addEventListener("visibilitychange", refresh);
    addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      removeEventListener("online", refresh);
    };
  }, [load]);

  const actions = useMemo(() => {
    type Changes = Partial<BlockValues> & { deleted_at?: string | null };

    /**
     * Changes a block that still exists, or only one that nobody has touched
     * since `version`. Resolves to no row when there is no such block.
     */
    async function write(id: string, changes: Changes, version?: string) {
      saves.current += 1;
      const turn = (newest.current[id] ?? 0) + 1;
      newest.current[id] = turn;
      const query = supabase().from("blocks").update(changes).eq("id", id);
      const { data, error, status } = await (
        version ? query.eq("updated_at", version) : query.is("deleted_at", null)
      )
        .select(COLUMNS)
        .maybeSingle<Block>();
      saves.current += 1;
      const isNewest = newest.current[id] === turn;
      if (data && isNewest) show(data);
      return { row: data, isNewest, problem: error && reasonFor({ error, status }) };
    }

    const reasonFor = (outcome: Parameters<typeof neverArrived>[0]) =>
      neverArrived(outcome) ? NOT_CONNECTED : SAVE_FAILED;
    const stillHere = (reason: string) => `${reason} What you entered is still here.`;

    /** Takes a saved change back, unless the block has changed again since. */
    const undoing = (saved: Block, changes: Changes, said: string) => async () => {
      const { row, problem } = await write(saved.id, changes, saved.updated_at);
      if (problem) return toast(`${problem} Nothing was changed.`);
      if (row) return toast(said);
      toast(`${saved.name} has changed since, so it was left as it is.`);
      void load(weekOf(saved.day));
    };

    const now = () => new Date().toISOString();

    const actions: Pick<
      Blocks,
      "addBlock" | "changeBlock" | "deleteBlock" | "moveBlock"
    > = {
      async addBlock(id, values) {
        saves.current += 1;
        const { data, error, status } = await supabase()
          .from("blocks")
          .insert({ id, ...values })
          .select(COLUMNS)
          .maybeSingle<Block>();
        saves.current += 1;
        let saved = data;
        if (error?.code === ALREADY_THERE) {
          // An earlier try did arrive, only its answer was lost.
          saved = (await write(id, values)).row;
        }
        if (!saved) return stillHere(error ? reasonFor({ error, status }) : SAVE_FAILED);
        show(saved);
        toast(
          `${saved.name} planned for ${dayWord(saved.day, dayOf(new Date()))} at ${toClock(saved.plan_start)}`,
          undoing(saved, { deleted_at: now() }, `${saved.name} removed again`),
        );
        return null;
      },

      async changeBlock(block, values) {
        // Only what changed is sent, so a change to another part of the block
        // on another device is kept.
        const changed = Object.entries(values).filter(
          ([key, value]) => block[key as keyof BlockValues] !== value,
        );
        if (!changed.length) return null;
        const { row, problem } = await write(block.id, Object.fromEntries(changed));
        if (problem) return stillHere(problem);
        if (!row) {
          show({ ...block, deleted_at: now() });
          return DELETED_ELSEWHERE;
        }
        const before = Object.fromEntries(
          changed.map(([key]) => [key, block[key as keyof BlockValues]]),
        );
        toast("Changes saved", undoing(row, before, "Changed back"));
        return null;
      },

      async deleteBlock(block) {
        const { row, problem } = await write(block.id, { deleted_at: now() });
        if (problem) return `${problem} Nothing was changed.`;
        if (!row) show({ ...block, deleted_at: now() });
        toast(
          `${block.name} deleted`,
          row ? undoing(row, { deleted_at: null }, `${block.name} is back`) : undefined,
        );
        return null;
      },

      async moveBlock(block, start) {
        const times = {
          plan_start: start,
          plan_end: start + block.plan_end - block.plan_start,
        };
        show({ ...block, ...times });
        const { row, isNewest, problem } = await write(block.id, times);
        if (problem) {
          if (isNewest) show(block);
          return toast(`${problem} Nothing was changed.`);
        }
        if (!row) {
          show({ ...block, deleted_at: now() });
          return toast(DELETED_ELSEWHERE);
        }
        const { plan_start, plan_end } = block;
        toast(
          `${block.name} moved to ${toClock(start)}`,
          undoing(row, { plan_start, plan_end }, `${block.name} moved back`),
        );
      },
    };
    return actions;
  }, [load, show, toast]);

  const value = useMemo(
    () => ({ all, weeks, ensureWeek, reloadWeek, ...actions }),
    [all, weeks, ensureWeek, reloadWeek, actions],
  );
  return <BlocksContext.Provider value={value}>{children}</BlocksContext.Provider>;
}
