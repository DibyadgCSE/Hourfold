"use client";

import Link from "next/link";
import { useState } from "react";
import { authProblem } from "@/lib/auth-messages";
import type { AuthError } from "@supabase/supabase-js";
import { AccountPage, Notice } from "./account-page";
import styles from "./account-page.module.css";
import { ResendButton } from "./form-parts";

/**
 * Shown after sign up and after asking for a new password. It never says
 * whether an account exists, so strangers cannot test who uses Hourfold.
 */
export function CheckEmail({
  lead,
  help,
  resend,
  onChangeEmail,
}: {
  lead: string;
  help: string;
  resend: () => Promise<{ error: AuthError | null }>;
  onChangeEmail: () => void;
}) {
  const [problem, setProblem] = useState("");
  return (
    <AccountPage title="Check your email" lead={lead} focusTitle>
      {problem && <Notice bad>{problem}</Notice>}
      <div className={styles.help}>
        <p className="hf-strong">Nothing there after a few minutes?</p>
        <p className="hf-small">{help}</p>
        <div className={`hf-row hf-wrap ${styles.actions}`}>
          <ResendButton
            onResend={async () => {
              const { error } = await resend();
              setProblem(error ? authProblem(error).text : "");
              return !error;
            }}
          />
          <button type="button" className="hf-btn hf-btn-link" onClick={onChangeEmail}>
            Use a different email
          </button>
        </div>
      </div>
      <p className={`hf-small ${styles.centred}`}>
        <Link className="hf-link" href="/sign-in">
          Back to sign in
        </Link>
      </p>
    </AccountPage>
  );
}
