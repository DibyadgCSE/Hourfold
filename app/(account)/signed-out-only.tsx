"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/lib/session";

/** Sends people who are already signed in to their day. */
export function SignedOutOnly({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { status } = useSession();
  useEffect(() => {
    if (status === "signed-in") router.replace("/today");
  }, [status, router]);
  return status === "signed-in" ? null : children;
}
