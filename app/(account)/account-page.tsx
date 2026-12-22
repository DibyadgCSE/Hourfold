"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Logo } from "@/components/logo";
import styles from "./account-page.module.css";

/** The narrow page that every sign-in screen shares. */
export function AccountPage({
  title,
  lead,
  focusTitle = false,
  children,
}: {
  title: string;
  lead?: React.ReactNode;
  /** Set when this replaces another screen at the same address. */
  focusTitle?: boolean;
  children?: React.ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);

  return (
    <main className={styles.page}>
      <div>
        <Link className={styles.home} href="/">
          <Logo />
          <span className="visually-hidden">, back to the front page</span>
        </Link>
      </div>
      <div>
        <h1 className="page-title" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {lead && <p className={styles.lead}>{lead}</p>}
      </div>
      {children}
    </main>
  );
}

export function Notice({ children, bad }: { children: React.ReactNode; bad?: boolean }) {
  return (
    <div
      className={bad ? "hf-notice hf-notice-bad" : "hf-notice"}
      role={bad ? "alert" : undefined}
    >
      {children}
    </div>
  );
}
