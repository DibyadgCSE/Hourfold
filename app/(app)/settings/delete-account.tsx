"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { signOut } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { neverArrived } from "../use-save";

const WORD = "delete";

/**
 * The one place that asks for a second step, because nothing can bring an
 * account back.
 */
export function DeleteAccount({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function submit() {
    if (typed.trim().toLowerCase() !== WORD) {
      return setError(`Type the word ${WORD} to go on.`);
    }
    setDeleting(true);
    const outcome = await supabase().rpc("delete_my_account");
    if (outcome.error) {
      setDeleting(false);
      return setError(
        neverArrived(outcome)
          ? "No connection, so nothing was deleted. Try again when you are back online."
          : "Something went wrong on our side, so nothing was deleted. Try again in a moment.",
      );
    }
    await signOut();
    router.replace("/account-deleted");
  }

  return (
    <Dialog title="Delete your account" onClose={onClose}>
      <p>
        This removes your account, your plans, your recorded time, your projects
        and your settings. Nobody can bring them back.
      </p>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!deleting) void submit();
        }}
      >
        <Field
          label={`Type ${WORD} to confirm`}
          autoComplete="off"
          autoCapitalize="none"
          value={typed}
          error={error}
          onChange={(event) => {
            setTyped(event.target.value);
            setError("");
          }}
        />
        <button className="hf-btn hf-btn-form" disabled={deleting}>
          {deleting ? "Deleting your account" : "Delete my account"}
        </button>
      </form>
    </Dialog>
  );
}
