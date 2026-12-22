import type { Metadata } from "next";
import { Suspense } from "react";
import { SignedOutOnly } from "../signed-out-only";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <SignedOutOnly>
      <Suspense>
        <SignInForm />
      </Suspense>
    </SignedOutOnly>
  );
}
