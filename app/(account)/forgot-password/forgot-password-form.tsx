"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/field";
import { emailProblem } from "@/lib/auth-messages";
import { emailLink } from "@/lib/email-links";
import { googleReady, supabase } from "@/lib/supabase";
import { AccountPage, Notice } from "../account-page";
import styles from "../account-page.module.css";
import { CheckEmail } from "../check-email";
import { SubmitButton } from "../form-parts";
import { useAccountForm } from "../use-account-form";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { form, busy, slow, errorAt, send } = useAccountForm();
  const address = email.trim();
  const sendLink = () => 
    supabase().auth.resetPasswordForEmail(address, {
      redirectTo: emailLink("/reset-password"),
    });

  if (sent) {
    return (
      <CheckEmail
        lead={`If there is an account for ${address}, a link is on its way. It works for one hour.`}
        help={`Look in your spam folder, or check that the address is right.${
          googleReady
            ? " If you signed up with Google, go back and use that button instead."
            : ""
        }`}
        resend={sendLink}
        onChangeEmail={() => setSent(false)}
      />
    );
  }

  return (
    <AccountPage
      title="Reset your password"
      lead="Enter your email and we will send you a link to choose a new one"
    >
      {errorAt("form") && <Notice bad>{errorAt("form")}</Notice>}
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          if (await send(emailProblem(address), sendLink)) setSent(true);
        }}
      >
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errorAt("email")}
        />
        <SubmitButton
          busy={busy}
          slow={slow}
          label="Send the link"
          busyLabel="Sending the link"
        />
      </form>
      <p className={`hf-small ${styles.centred}`}>
        <Link className="hf-link" href="/sign-in">
          Back to sign in
        </Link>
      </p>
    </AccountPage>
  );
}
