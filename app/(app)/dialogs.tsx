"use client";

import { createContext, useCallback, useContext, useState } from "react";
import type { Day } from "@/lib/dates";
import type { Span } from "@/lib/day-plan";
import { AddDialog, type AddMode } from "./add-dialog";
import { BlockDialog } from "./block-dialog";
import { useDayStore } from "./day-store";
import { EndedDialog } from "./ended-dialog";
import { GapDialog } from "./gap-dialog";
import { VoiceDialog } from "./voice-dialog";

type Open =
  | { kind: "add"; day: Day; mode?: AddMode; taskId?: string }
  | { kind: "block"; blockId: string }
  | { kind: "gap"; day: Day; time: Span }
  | { kind: "voice" }
  /** Asks when a timer from an earlier day really ended, then goes on. */
  | { kind: "ended"; then?: () => void };

const DialogsContext = createContext<(open: Open) => void>(() => {});

/** Opens one of the forms about a day. They work on every page. */
export const useDialogs = () => useContext(DialogsContext);

export function DialogsProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState<(Open & { key: string }) | null>(null);
  const { rows } = useDayStore();
  const show = useCallback(
    (next: Open) => setOpen({ ...next, key: crypto.randomUUID() }),
    [],
  );
  // Something may have been opened by the time this one is done.
  const close = () =>
    setOpen((current) => (current?.key === open?.key ? null : current));

  let dialog = null;
  if (open?.kind === "add") {
    dialog = <AddDialog key={open.key} start={open} onClose={close} />;
  } else if (open?.kind === "block") {
    const block = rows.blocks[open.blockId];
    if (block) dialog = <BlockDialog key={open.key} blockId={block.id} onClose={close} />;
  } else if (open?.kind === "gap") {
    dialog = <GapDialog key={open.key} day={open.day} time={open.time} onClose={close} />;
  } else if (open?.kind === "ended") {
    dialog = <EndedDialog key={open.key} then={open.then} onClose={close} />;
  } else if (open?.kind === "voice") {
    dialog = <VoiceDialog key={open.key} onClose={close} />;
  }
  return (
    <DialogsContext.Provider value={show}>
      {children}
      {dialog}
    </DialogsContext.Provider>
  );
}
