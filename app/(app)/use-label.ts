"use client";

import type { BlockRow } from "@/lib/day-rows";
import { projectOf } from "@/lib/projects";
import { useAppData } from "./app-data";
import { useDayStore } from "./day-store";

/** Names the project or area of a block, or undefined when it has neither. */
export function useLabel() {
  const { rows } = useDayStore();
  const { allAreas } = useAppData();
  return (block: BlockRow) =>
    projectOf(rows, block)?.name ??
    allAreas.find(({ id }) => id === block.area_id)?.name;
}
