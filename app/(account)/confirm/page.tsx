import type { Metadata } from "next";
import { Suspense } from "react";
import { Confirm } from "./confirm";

export const metadata: Metadata = { title: "Confirm your email" };

export default function ConfirmPage() {
  return (
    <Suspense>
      <Confirm />
    </Suspense>
  );
}
