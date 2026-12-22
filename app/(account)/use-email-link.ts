"use client";

import {
  isAuthRetryableFetchError,
  type AuthError,
  type User,
} from "@supabase/supabase-js";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { accountsReady, supabase } from "@/lib/supabase";

type Answer = { user: User | null; error: AuthError | null };

export type LinkState =
  | { status: "checking" }
  | { status: "unreachable" }
  | { status: "expired" }
  | { status: "accepted"; user: User };

// A link works once, so each one is sent once even if the screen starts twice.
const sent = new Map<string, Promise<Answer>>();

function verify(token: string, type: "email" | "recovery") {
  let answer = sent.get(token);
  if (!answer) {
    answer = supabase()
      .auth.verifyOtp({ token_hash: token, type })
      .then(({ data, error }) => ({ user: data.user, error }));
    sent.set(token, answer);
  }
  return answer;
}

/** Trades the token in an emailed link for a signed-in session. */
export function useEmailLink(type: "email" | "recovery"): LinkState & { retry: () => void } {
  const token = useSearchParams().get("token_hash");
  const usable = accountsReady && token !== null;
  const [state, setState] = useState<LinkState>({
    status: usable ? "checking" : "expired",
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!usable) return;
    let current = true;
    verify(token, type).then(({ user, error }) => {
      if (!current) return;
      if (user) setState({ status: "accepted", user });
      else if (error && isAuthRetryableFetchError(error)) {
        sent.delete(token);
        setState({ status: "unreachable" });
      } else setState({ status: "expired" });
    });
    return () => {
      current = false;
    };
  }, [usable, token, type, attempt]);

  const retry = useCallback(() => {
    setState({ status: "checking" });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
