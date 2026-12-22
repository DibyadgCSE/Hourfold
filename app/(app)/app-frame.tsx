"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { dayOf, isDay } from "@/lib/dates";
import { usePersonData } from "@/lib/person-data";
import { choseToLeave, useSession } from "@/lib/session";
import { AppDataProvider } from "./app-data";
import styles from "./app-frame.module.css";
import { AddBlockDialog, type NewBlock } from "./block-dialogs";
import { BlocksProvider } from "./blocks";
import { LoadFailed, Loading } from "./loading-states";
import { OfflineNotice } from "./offline-notice";

const places: { href: string; label: string; icon: IconName }[] = [
  { href: "/today", label: "Today", icon: "today" },
  { href: "/projects", label: "Projects", icon: "projects" },
  { href: "/reports", label: "Reports", icon: "reports" },
];

/** The menu, and the gate in front of every screen that needs an account. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const session = useSession();
  const user = session.status === "signed-in" ? session.user : null;
  const loaded = usePersonData(user?.id ?? null);
  const needsSetup = loaded.status === "loaded" && !loaded.data.profile;

  const [adding, setAdding] = useState<NewBlock | null>(null);
  const wasSignedIn = useRef(false);

  useEffect(() => {
    if (session.status === "signed-in") wasSignedIn.current = true;
    if (session.status !== "signed-out" || choseToLeave()) return;
    const params = new URLSearchParams(location.search);
    if (wasSignedIn.current) router.replace("/sign-in?reason=ended");
    // Google sends people back here with an error when they stop halfway.
    else if (params.has("error")) router.replace("/sign-in?reason=google");
    else router.replace("/sign-in");
  }, [session.status, router]);

  useEffect(() => {
    if (needsSetup) router.replace("/set-up");
  }, [needsSetup, router]);

  const current = (href: string) => (path === href ? "page" : undefined);

  /** Adds to the day on the screen, or to today from any other page. */
  function add() {
    const shown = new URLSearchParams(location.search).get("day");
    setAdding({ day: isDay(shown) ? shown : dayOf(new Date()) });
  }

  let ready = false;
  let content = <Loading />;
  if (session.status === "unreachable") content = <LoadFailed onRetry={session.retry} />;
  else if (loaded.status === "failed") content = <LoadFailed onRetry={loaded.retry} />;
  else if (user && loaded.status === "loaded" && loaded.data.profile) {
    ready = true;
    content = (
      <AppDataProvider
        key={user.id}
        user={user}
        loaded={{ ...loaded.data, profile: loaded.data.profile }}
      >
        <BlocksProvider>
          {children}
          {adding && <AddBlockDialog start={adding} onClose={() => setAdding(null)} />}
        </BlocksProvider>
      </AppDataProvider>
    );
  }

  return (
    <div className={styles.frame}>
      <a className={styles.skip} href="#content">
        Skip to content
      </a>
      <header className={styles.side}>
        <div className={styles.logo}>
          <Logo />
        </div>
        <nav aria-label="Main" className={styles.menu}>
          {places.map(({ href, label, icon }) => (
            <Link key={href} href={href} aria-current={current(href)}>
              <Icon name={icon} size={18} />
              {label}
            </Link>
          ))}
          <Link className={styles.apart} href="/settings" aria-current={current("/settings")}>
            <Icon name="settings" size={18} />
            Settings
          </Link>
        </nav>
      </header>
      <main id="content" tabIndex={-1} className={styles.main}>
        <OfflineNotice />
        {content}
      </main>
      <nav aria-label="Main, phone" className={styles.tabs}>
        {places.map(({ href, label, icon }) => (
          <Link key={href} href={href} aria-current={current(href)}>
            <Icon name={icon} size={22} />
            {label}
          </Link>
        ))}
        <button
          type="button"
          className={`hf-btn hf-btn-main ${styles.add}`}
          aria-label="Add"
          disabled={!ready}
          onClick={add}
        >
          <Icon name="plus" size={22} />
        </button>
      </nav>
    </div>
  );
}
