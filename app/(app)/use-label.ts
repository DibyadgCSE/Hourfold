"use client";

import type { BlockRow } from "@/lib/day-rows";
import { projectOf } from "@/lib/projects";
import { useAppData } from "./app-data";
import { useDayStore } from "./day-store";

/** Finds the project or area of a block, or undefined when it has neither. */
export function useLabelled() {
  const { rows } = useDayStore();
  const { allAreas } = useAppData();
  return (block: BlockRow) =>
    projectOf(rows, block) ?? allAreas.find(({ id }) => id === block.area_id);
}

/** The same, but only its name. */
export function useLabel() {
  const labelled = useLabelled();
  return (block: BlockRow) => labelled(block)?.name;
}
