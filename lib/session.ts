"use client";

import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { accountsReady, supabase } from "./supabase";

export type SessionState =
  | { status: "checking" }
  | { status: "unreachable" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: User };

/** Who is signed in on this device, kept up to date across tabs. */
export function useSession(): SessionState & { retry: () => void } {
  const [state, setState] = useState<SessionState>(
    accountsReady ? { status: "checking" } : { status: "signed-out" },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!accountsReady) return;
    let current = true;
    const { auth } = supabase();

    auth.getSession().then(({ data, error }) => {
      if (!current) return;
      if (data.session) setState({ status: "signed-in", user: data.session.user });
      else if (error && isAuthRetryableFetchError(error)) {
        // The person may well be signed in, so do not send them away.
        setState({ status: "unreachable" });
      } else setState({ status: "signed-out" });
    });

    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") return;
      if (session) {
        // Keep the same object for the same person, so a renewed session in
        // the background does not reload the screen.
        setState((before) =>
          before.status === "signed-in" && before.user.id === session.user.id
            ? before
            : { status: "signed-in", user: session.user },
        );
      } else if (event === "SIGNED_OUT") setState({ status: "signed-out" });
    });

    return () => {
      current = false;
      data.subscription.unsubscribe();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "checking" });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}

let leaving = false;

/** True once, after the person signed out themselves on this page. */
export function choseToLeave() {
  const answer = leaving;
  leaving = false;
  return answer;
}

/** Signs out on this device only. Other devices stay signed in. */
export async function signOut() {
  leaving = true;
  await supabase().auth.signOut({ scope: "local" });
}
