"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AccountPage } from "../account-page";
import { LinkUnreachable } from "../link-unreachable";
import { useEmailLink } from "../use-email-link";

/** Where the link in the sign-up email leads. */
export function Confirm() {
  const router = useRouter();
  const link = useEmailLink("email");

  useEffect(() => {
    if (link.status === "accepted") router.replace("/set-up");
  }, [link.status, router]);

  if (link.status === "unreachable") return <LinkUnreachable onRetry={link.retry} />;
  if (link.status === "expired") {
    return (
      <AccountPage
        title="This link no longer works"
        lead="Confirmation links work once, for one hour. Sign in to carry on. If your address still needs confirming, you can get a new link there."
        focusTitle
      >
        <Link className="hf-btn hf-btn-main hf-btn-form" href="/sign-in">
          Sign in
        </Link>
      </AccountPage>
    );
  }
  return (
    <AccountPage title="Confirming your email">
      <p className="hf-small" role="status">
        This takes a moment
      </p>
    </AccountPage>
  );
}
