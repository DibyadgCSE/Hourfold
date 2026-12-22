"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "@/components/field";
import { MIN_PASSWORD, newPasswordProblem } from "@/lib/auth-messages";
import { supabase } from "@/lib/supabase";
import { AccountPage, Notice } from "../account-page";
import styles from "../account-page.module.css";
import { SubmitButton } from "../form-parts";
import { LinkUnreachable } from "../link-unreachable";
import { useAccountForm } from "../use-account-form";
import { useEmailLink } from "../use-email-link";

/** Where the link in the password email leads. */
export function ResetPassword() {
  const router = useRouter();
  const link = useEmailLink("recovery");
  const [password, setPassword] = useState("");
  const { form, busy, slow, errorAt, send } = useAccountForm();

  if (link.status === "unreachable") return <LinkUnreachable onRetry={link.retry} />;
  if (link.status === "expired") {
    return (
      <AccountPage
        title="This link no longer works"
        lead="Reset links work once, for one hour. Your password has not changed."
        focusTitle
      >
        <Link className="hf-btn hf-btn-main hf-btn-form" href="/forgot-password">
          Send me a new link
        </Link>
        <p className={`hf-small ${styles.centred}`}>
          <Link className="hf-link" href="/sign-in">
            Back to sign in
          </Link>
        </p>
      </AccountPage>
    );
  }
  if (link.status === "checking") {
    return (
      <AccountPage title="Choose a new password">
        <p className="hf-small" role="status">
          Checking your link
        </p>
      </AccountPage>
    );
  }

  return (
    <AccountPage title="Choose a new password" lead={`For ${link.user.email}`}>
      {errorAt("form") && <Notice bad>{errorAt("form")}</Notice>}
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const { auth } = supabase();
          const done = await send(newPasswordProblem(password), () =>
            auth.updateUser({ password }),
          );
          if (!done) return;
          // Someone who knew the old password should not stay signed in.
          await auth.signOut({ scope: "others" });
          router.replace("/today");
        }}
      >
        {/* Lets password managers save the new password under the right name. */}
        <input
          type="email"
          autoComplete="username"
          value={link.user.email}
          readOnly
          hidden
        />
        <Field
          label="New password"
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
          label="Save and sign in"
          busyLabel="Saving your password"
        />
      </form>
    </AccountPage>
  );
}
