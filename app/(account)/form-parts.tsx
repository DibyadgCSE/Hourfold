"use client";

import { useEffect, useState } from "react";
import { googleReady, supabase } from "@/lib/supabase";
import styles from "./account-page.module.css";

export function SubmitButton({
  busy,
  slow,
  label,
  busyLabel,
}: {
  busy: boolean;
  slow: boolean;
  label: string;
  busyLabel: string;
}) {
  return (
    <>
      <button className="hf-btn hf-btn-main hf-btn-form" disabled={busy}>
        {busy ? busyLabel : label}
      </button>
      <p className={`hf-small ${styles.centred}`} role="status" hidden={!slow}>
        {slow && "Still working. Your connection seems slow."}
      </p>
    </>
  );
}

/** Shown only once Google sign-in is set up in Supabase. */
export function GoogleButton({ disabled }: { disabled: boolean }) {
  if (!googleReady) return null;
  return (
    <>
      <button
        type="button"
        className="hf-btn hf-btn-form"
        disabled={disabled}
        onClick={() =>
          supabase().auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: `${location.origin}/today` },
          })
        }
      >
        Continue with Google
      </button>
      <div className={`hf-small ${styles.or}`}>or use your email</div>
    </>
  );
}

/** Supabase sends one email a minute to the same address. */
const RESEND_AFTER = 60_000;

/** "Send it again", which can be pressed once a minute. */
export function ResendButton({ onResend }: { onResend: () => Promise<boolean> }) {
  const [state, setState] = useState<"waiting" | "ready" | "sending" | "sent">("waiting");
  useEffect(() => {
    if (state !== "waiting" && state !== "sent") return;
    const timer = setTimeout(() => setState("ready"), RESEND_AFTER);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <button
      type="button"
      className="hf-btn"
      disabled={state !== "ready"}
      onClick={async () => {
        setState("sending");
        setState((await onResend()) ? "sent" : "ready");
      }}
    >
      {
        {
          waiting: "Send it again in a minute",
          ready: "Send it again",
          sending: "Sending",
          sent: "Sent again",
        }[state]
      }
    </button>
  );
}
