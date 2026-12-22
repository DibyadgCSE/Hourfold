"use client";

import Link from "next/link";
import { useSession } from "@/lib/session";
import styles from "./landing.module.css";

// Until it is known who this is, the page is the one for a new visitor.
const useIsSignedIn = () => useSession().status === "signed-in";

export function HeaderActions() {
  if (useIsSignedIn()) {
    return (
      <Link className="hf-btn" href="/today">
        Open your day
      </Link>
    );
  }
  return (
    <>
      <Link className={styles.signIn} href="/sign-in">
        Sign in
      </Link>
      <Link className="hf-btn" href="/sign-up">
        Create account
      </Link>
    </>
  );
}

/** The main way in, with something else to press beside it. */
export function StartActions({ children }: { children?: React.ReactNode }) {
  const isSignedIn = useIsSignedIn();
  return (
    <div className="hf-row hf-wrap">
      <Link
        className={`hf-btn ${styles.large}`}
        href={isSignedIn ? "/today" : "/sign-up"}
      >
        {isSignedIn ? "Open your day" : "Plan your first day"}
      </Link>
      {children ??
        (!isSignedIn && (
          <Link className={`hf-btn hf-btn-ghost ${styles.large}`} href="/sign-in">
            Sign in
          </Link>
        ))}
    </div>
  );
}
