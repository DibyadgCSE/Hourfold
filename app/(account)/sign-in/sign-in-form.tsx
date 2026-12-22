"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Field } from "@/components/field";
import { emailProblem } from "@/lib/auth-messages";
import { resendConfirmation } from "@/lib/email-links";
import { supabase } from "@/lib/supabase";
import { AccountPage, Notice } from "../account-page";
import styles from "../account-page.module.css";
import { CheckEmail } from "../check-email";
import { GoogleButton, SubmitButton } from "../form-parts";
import { useAccountForm } from "../use-account-form";

export function SignInForm() {
  const reason = useSearchParams().get("reason");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const { form, busy, slow, error, errorAt, send } = useAccountForm();
  const address = email.trim();
  const unconfirmed = error?.code === "email_not_confirmed";
  const resend = () => resendConfirmation(address);

  if (sent) {
    return (
      <CheckEmail
        lead={`We sent a new link to ${address}. Press it to confirm the address and start planning. It works for one hour.`}
        help="Look in your spam folder, or check that the address is right."
        resend={resend}
        onChangeEmail={() => setSent(false)}
      />
    );
  }

  return (
    <AccountPage title="Sign in">
      {!error && reason === "ended" && (
        <Notice>You were signed out. Everything you saved is safe.</Notice>
      )}
      {!error && reason === "google" && (
        <Notice bad>
          Google sign-in was stopped before it finished. Try again, or use your
          email and password.
        </Notice>
      )}
      {unconfirmed ? (
        <Notice bad>
          This email address is not confirmed yet. Press the link we sent you, or{" "}
          <button
            type="button"
            className="hf-link"
            style={{ color: "inherit" }}
            disabled={busy}
            onClick={async () => {
              if (await send(null, resend)) setSent(true);
            }}
          >
            get a new link
          </button>
          .
        </Notice>
      ) : (
        errorAt("form") && <Notice bad>{errorAt("form")}</Notice>
      )}
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          // SignedOutOnly opens the day once this goes through.
          await send(
            emailProblem(address) ??
              (password ? null : { where: "password", text: "Enter your password." }),
            () => supabase().auth.signInWithPassword({ email: address, password }),
          );
        }}
      >
        <GoogleButton disabled={busy} />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errorAt("email")}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errorAt("password")}
        />
        <SubmitButton busy={busy} slow={slow} label="Sign in" busyLabel="Signing in" />
      </form>
      <div className={`hf-small ${styles.centred}`}>
        <p>
          <Link className="hf-link" href="/forgot-password">
            Forgot your password?
          </Link>
        </p>
        <p>
          New to Hourfold?{" "}
          <Link className="hf-link" href="/sign-up">
            Create an account
          </Link>
        </p>
      </div>
    </AccountPage>
  );
}
