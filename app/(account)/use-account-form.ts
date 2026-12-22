"use client";

import type { AuthError } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { useSlow } from "@/components/use-slow";
import { authProblem, type FormError } from "@/lib/auth-messages";

/**
 * What every sign-in form does: check first, send once, say what went wrong,
 * and put the cursor where it can be fixed. What was typed always stays.
 */
export function useAccountForm() {
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<(FormError & { code?: string }) | null>(null);
  const slow = useSlow(busy);

  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [error]);

  /** Resolves to true when `request` went through. */
  async function send(
    problem: FormError | null,
    request: () => Promise<{ error: AuthError | null }>,
  ) {
    if (busy) return false;
    setError(problem);
    if (problem) return false;
    setBusy(true);
    const { error: failure } = await request();
    setBusy(false);
    if (failure) setError({ ...authProblem(failure), code: failure.code });
    return !failure;
  }

  const errorAt = (where: FormError["where"]) =>
    error?.where === where ? error.text : undefined;

  return { form, busy, slow, error, errorAt, send };
}
