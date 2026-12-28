"use client";

import { FunctionsFetchError, FunctionsHttpError } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import type { VoiceProblem, VoiceReply } from "@/supabase/functions/plan-by-voice/reply";
import type { Day } from "./dates";
import { supabase } from "./supabase";

const FUNCTION = "plan-by-voice";
/** A little longer than the server itself waits for Gemini. */
const LONGEST_WAIT = 30_000;

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Some browsers block storage. It is then asked again next time.
  }
}
function recall(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const allowedKey = (userId: string) => `hourfold-voice-${userId}`;
const agreedKey = (userId: string) => `hourfold-voice-agreed-${userId}`;

/**
 * Whether this person can plan by voice. The answer of last time counts until
 * the new one is in, so the button does not jump in after every start.
 */
export function useVoiceAllowed(userId: string) {
  const [allowed, setAllowed] = useState(() => recall(allowedKey(userId)) === "yes");
  useEffect(() => {
    let isHere = true;
    void supabase()
      .functions.invoke<{ allowed: boolean }>(FUNCTION, { method: "GET" })
      .then(({ data }) => {
        // Without an answer, such as offline, nothing changes.
        if (!data || !isHere) return;
        remember(allowedKey(userId), data.allowed ? "yes" : "no");
        setAllowed(data.allowed);
      });
    return () => {
      isHere = false;
    };
  }, [userId]);
  return allowed;
}

/** Whether they were told on this device that Google gets the recording. */
export const hasAgreedToVoice = (userId: string) => recall(agreedKey(userId)) === "yes";
export const agreeToVoice = (userId: string) => remember(agreedKey(userId), "yes");

export type VoiceAnswer =
  | { reply: VoiceReply; problem: null }
  | { reply: null; problem: VoiceProblem | "offline" };

/** Sends a recording, and resolves to the plans in it or to what went wrong. */
export async function askForPlans(
  audio: Blob,
  now: { today: Day; minute: number },
  signal: AbortSignal,
): Promise<VoiceAnswer> {
  const body = new FormData();
  body.set("audio", audio);
  body.set("day", now.today);
  body.set("minute", String(now.minute));
  const { data, error } = await supabase().functions.invoke<VoiceReply>(FUNCTION, {
    body,
    signal,
    timeout: LONGEST_WAIT,
  });
  if (data && !error) return { reply: data, problem: null };
  if (error instanceof FunctionsHttpError) {
    const answer = await (error.context as Response).json().catch(() => null);
    return { reply: null, problem: answer?.problem ?? "failed" };
  }
  // A wait that was too long also ends here, but then there is a connection.
  const isOffline =
    error instanceof FunctionsFetchError &&
    (error.context as Error | undefined)?.name !== "AbortError";
  return { reply: null, problem: isOffline ? "offline" : "failed" };
}
