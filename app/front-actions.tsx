"use client";

import Link from "next/link";
import { useSession } from "@/lib/session";

/** The way in: sign up or sign in, or straight to the day when signed in. */
export function FrontActions() {
  const { status } = useSession();
  return (
    <div
      className="hf-row hf-wrap"
      style={{ justifyContent: "center", paddingTop: 16, minHeight: 64 }}
    >
      {status === "signed-in" ? (
        <Link className="hf-btn hf-btn-main hf-btn-form" href="/today">
          Open your day
        </Link>
      ) : (
        status !== "checking" && (
          <>
            <Link className="hf-btn hf-btn-main hf-btn-form" href="/sign-up">
              Create account
            </Link>
            <Link className="hf-btn hf-btn-form" href="/sign-in">
              Sign in
            </Link>
          </>
        )
      )}
    </div>
  );
}
