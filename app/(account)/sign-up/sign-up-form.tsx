"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/field";
import { emailProblem, MIN_PASSWORD, newPasswordProblem } from "@/lib/auth-messages";
import { emailLink, resendConfirmation } from "@/lib/email-links";
import { supabase } from "@/lib/supabase";
import { AccountPage, Notice } from "../account-page";
import styles from "../account-page.module.css";
import { CheckEmail } from "../check-email";
import { GoogleButton, SubmitButton } from "../form-parts";
import { useAccountForm } from "../use-account-form";

/**
 * Supabase hides that an address is taken only with certain settings. Treat the
 * answer it gives otherwise the same way, so this screen never tells.
 */
async function signUp(email: string, password: string) {
  const { error } = await supabase().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: emailLink("/confirm") },
  });
  return { error: error?.code === "user_already_exists" ? null : error };
}

export function SignUpForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const { form, busy, slow, errorAt, send } = useAccountForm();
  const address = email.trim();

  if (sent) {
    return (
      <CheckEmail
        lead={`We sent a link to ${address}. Press it to confirm the address and start planning. It works for one hour.`}
        help="Look in your spam folder, or check that the address is right. If you already have an account, no new link is sent, so sign in instead."
        resend={() => resendConfirmation(address)}
        onChangeEmail={() => setSent(false)}
      />
    );
  }

  return (
    <AccountPage
      title="Create your account"
      lead="Plan your day, then see where your time really went"
    >
      {errorAt("form") && <Notice bad>{errorAt("form")}</Notice>}
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const done = await send(
            emailProblem(address) ?? newPasswordProblem(password),
            () => signUp(address, password),
          );
          if (done) setSent(true);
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
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD} characters`}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errorAt("password")}
        />
        <SubmitButton
          busy={busy}
          slow={slow}
          label="Create account"
          busyLabel="Creating your account"
        />
      </form>
      <p className={`hf-small ${styles.centred}`}>
        Already have an account?{" "}
        <Link className="hf-link" href="/sign-in">
          Sign in
        </Link>
      </p>
    </AccountPage>
  );
}
