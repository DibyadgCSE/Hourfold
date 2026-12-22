"use client";

import { useCallback } from "react";
import { useToast } from "@/components/toast";

type Outcome = { error: { code?: string } | null; status: number };

/** True when a request never reached the server. */
export const neverArrived = (outcome: Outcome) =>
  outcome.error !== null && outcome.status === 0;

export const SAVE_FAILED = "This did not save. Something went wrong on our side.";
export const NOT_CONNECTED = "No connection, so this is not saved.";

/**
 * Saves a change that is already on the screen. If saving fails, the change is
 * taken back and the person is told. Resolves to true when it was saved.
 */
export function useSave() {
  const toast = useToast();
  return useCallback(
    async (change: {
      request: () => PromiseLike<Outcome>;
      rollBack: () => void;
      saved: string;
      undo?: () => void;
    }) => {
      const outcome = await change.request();
      if (outcome.error) {
        change.rollBack();
        const reason = neverArrived(outcome) ? NOT_CONNECTED : SAVE_FAILED;
        toast(`${reason} Nothing was changed.`);
        return false;
      }
      toast(change.saved, change.undo);
      return true;
    },
    [toast],
  );
}
