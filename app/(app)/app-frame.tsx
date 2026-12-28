"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon, type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { now } from "@/lib/clock";
import { dayOf, isDay } from "@/lib/dates";
import { usePersonData } from "@/lib/person-data";
import { choseToLeave, useSession } from "@/lib/session";
import { useVoiceAllowed } from "@/lib/voice";
import { AppDataProvider, useAppData } from "./app-data";
import styles from "./app-frame.module.css";
import { DayStoreProvider, useRunning } from "./day-store";
import { DialogsProvider, useDialogs } from "./dialogs";
import { LoadFailed, Loading } from "./loading-states";
import { OfflineNotice } from "./offline-notice";
import { RecordingBar, RecordingPanel } from "./recording-panels";

const places: { href: string; label: string; icon: IconName }[] = [
  { href: "/today", label: "Today", icon: "today" },
  { href: "/projects", label: "Projects", icon: "projects" },
  { href: "/reports", label: "Reports", icon: "reports" },
];

/** The menu, and the gate in front of every screen that needs an account. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const session = useSession();
  const user = session.status === "signed-in" ? session.user : null;
  const loaded = usePersonData(user?.id ?? null);
  const needsSetup = loaded.status === "loaded" && !loaded.data.profile;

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

  if (user && loaded.status === "loaded" && loaded.data.profile) {
    return (
      <AppDataProvider
        key={user.id}
        user={user}
        loaded={{ ...loaded.data, profile: loaded.data.profile }}
      >
        <DayStoreProvider>
          <DialogsProvider>
            <OpenFrame>{children}</OpenFrame>
          </DialogsProvider>
        </DayStoreProvider>
      </AppDataProvider>
    );
  }

  let content = <Loading />;
  if (session.status === "unreachable") content = <LoadFailed onRetry={session.retry} />;
  else if (loaded.status === "failed") content = <LoadFailed onRetry={loaded.retry} />;
  return (
    <Frame>
      <OfflineNotice />
      {content}
    </Frame>
  );
}

/** The frame once everything that it shows is there. */
function OpenFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const openDialog = useDialogs();
  const isRecording = useRunning() !== null;
  const canUseVoice = useVoiceAllowed(useAppData().user.id);

  /** Adds to the day on the screen, or to today from any other page. */
  function add() {
    const shown = new URLSearchParams(location.search).get("day");
    openDialog({ kind: "add", day: isDay(shown) ? shown : dayOf(new Date(now())) });
  }

  return (
    <Frame
      onAdd={add}
      onVoice={canUseVoice ? () => openDialog({ kind: "voice" }) : undefined}
      isRecording={isRecording}
      // Today has its own, larger one.
      panel={path !== "/today" && <RecordingPanel />}
      bar={<RecordingBar />}
    >
      <OfflineNotice isRecording={isRecording} />
      {children}
    </Frame>
  );
}

function Frame({
  onAdd,
  onVoice,
  isRecording = false,
  panel,
  bar,
  children,
}: {
  onAdd?: () => void;
  /** Only for people who can plan by voice. */
  onVoice?: () => void;
  isRecording?: boolean;
  panel?: React.ReactNode;
  bar?: React.ReactNode;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const current = (href: string) => {
    if (path === href) return "page";
    // One project is a page of its own, inside Projects.
    return path === "/project" && href === "/projects" ? "true" : undefined;
  };
  return (
    <div className={styles.frame} data-recording={isRecording || undefined}>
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
        {panel}
        {/* Here and not on the page, so it stays in reach however far you scroll. */}
        <div className={`hf-row ${styles.addOnPc}`}>
          <button
            type="button"
            className="hf-btn hf-btn-icon"
            aria-label="Add block"
            title="Add block"
            disabled={!onAdd}
            onClick={onAdd}
          >
            <Icon name="plus" />
          </button>
          {onVoice && (
            <button
              type="button"
              className="hf-btn hf-btn-icon"
              aria-label="Plan by voice"
              title="Plan by voice"
              onClick={onVoice}
            >
              <Icon name="mic" />
            </button>
          )}
        </div>
      </header>
      <main id="content" tabIndex={-1} className={styles.main}>
        {children}
      </main>
      {bar}
      <nav aria-label="Main, phone" className={styles.tabs}>
        {places.map(({ href, label, icon }) => (
          <Link key={href} href={href} aria-current={current(href)}>
            <Icon name={icon} size={22} />
            {label}
          </Link>
        ))}
        {onVoice && (
          <button
            type="button"
            className={`hf-btn ${styles.voice}`}
            aria-label="Plan by voice"
            onClick={onVoice}
          >
            <Icon name="mic" size={22} />
          </button>
        )}
        <button
          type="button"
          className={`hf-btn hf-btn-main ${styles.add}`}
          aria-label="Add"
          disabled={!onAdd}
          onClick={onAdd}
        >
          <Icon name="plus" size={22} />
        </button>
      </nav>
    </div>
  );
}
