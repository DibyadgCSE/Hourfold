"use client";

import { useEffect, useId, useRef } from "react";
import { focusPageTitle } from "./focus";
import styles from "./dialog.module.css";

/**
 * A short form over the page. Render it to open it, and stop rendering it to
 * close it. Focus then returns to what opened it, or to the page title.
 */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    // On phone, starting in a field would cover the sheet with the keyboard.
    const start = matchMedia("(min-width: 821px)").matches ? "input" : "h2";
    dialog.querySelector<HTMLElement>(start)?.focus();
    return () => {
      dialog.close();
      // Safari does not focus a button when it is clicked, so the opener can be
      // the page itself.
      if (opener?.isConnected && opener !== document.body) opener.focus();
      else focusPageTitle();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className={styles.content}>
        <div className="hf-row">
          <h2 className={styles.title} id={titleId} tabIndex={-1}>
            {title}
          </h2>
          <button
            type="button"
            className={`hf-btn hf-btn-link ${styles.cancel}`}
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
