import type { Entry } from "./day-view";

/** Closer to the plan than this counts as following it. */
export const AS_PLANNED = 3;

/** How much was planned, and how much of exactly that was done. */
export type Progress = {
  /** Minutes in the plan, also what was skipped or is still to come. */
  planned: number;
  /** Minutes of the plan that were done. */
  done: number;
  /** From 0 to 100. It only says 100 when nothing is left. */
  percent: number;
  /** Planned blocks. */
  blocks: number;
  /** The ones with recorded time that is not still going on. */
  finished: number;
};

/**
 * Time over one plan does not make up for another, and unplanned time does not
 * count, so this answers "how much of what I planned did I do?".
 */
export function progressOf(entries: Entry[]): Progress {
  let planned = 0;
  let done = 0;
  let blocks = 0;
  let finished = 0;
  for (const { plan, minutes, recordings, isRunning } of entries) {
    if (!plan) continue;
    const length = plan.end - plan.start;
    const isFinished = recordings.length > 0 && !isRunning;
    planned += length;
    blocks += 1;
    if (isFinished) finished += 1;
    done +=
      isFinished && length - minutes < AS_PLANNED
        ? length
        : Math.floor(Math.min(minutes, length) + 0.01);
  }
  const percent = planned ? Math.floor((100 * done) / planned) : 0;
  return { planned, done, percent, blocks, finished };
}
