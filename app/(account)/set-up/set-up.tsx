"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Field } from "@/components/field";
import { useSlow } from "@/components/use-slow";
import { usePersonData } from "@/lib/person-data";
import { signOut, useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { fromClock, fromEndClock } from "@/lib/time";
import { AccountPage, Notice } from "../account-page";
import styles from "../account-page.module.css";
import { SubmitButton } from "../form-parts";

const suggested = ["Study", "Health", "Family", "Work", "Home", "Personal"];

/** Asks for the day and the areas once, before the first day opens. */
export function SetUp() {
  const router = useRouter();
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  const loaded = usePersonData(userId);
  const alreadyDone = loaded.status === "loaded" && loaded.data.profile !== null;
  const waiting = !userId || loaded.status !== "loaded" || alreadyDone;
  const slow = useSlow(waiting);

  useEffect(() => {
    if (session.status === "signed-out") router.replace("/sign-in");
    else if (alreadyDone) router.replace("/today");
  }, [session.status, alreadyDone, router]);

  if (session.status === "unreachable" || loaded.status === "failed") {
    return (
      <AccountPage
        title="We could not open your account"
        lead="Your connection may be down, or something went wrong on our side."
      >
        <button
          type="button"
          className="hf-btn hf-btn-main hf-btn-form"
          onClick={session.status === "unreachable" ? session.retry : loaded.retry}
        >
          Try again
        </button>
      </AccountPage>
    );
  }
  if (waiting) {
    return (
      <AccountPage title="Set up your day">
        <p className="hf-small" role="status">
          {slow ? "Still loading. Your connection seems slow." : "Loading"}
        </p>
      </AccountPage>
    );
  }
  return <SetUpForm />;
}

function SetUpForm() {
  const router = useRouter();
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("22:00");
  const [areas, setAreas] = useState(suggested);
  const [chosen, setChosen] = useState(["Study", "Health", "Family", "Personal"]);
  const [own, setOwn] = useState("");
  const [timeError, setTimeError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const slow = useSlow(busy);

  function toggle(area: string) {
    setChosen((now) =>
      now.includes(area) ? now.filter((other) => other !== area) : [...now, area],
    );
  }

  function addOwn() {
    const name = own.trim();
    if (!name) return;
    const known = areas.find((area) => area.toLowerCase() === name.toLowerCase());
    const area = known ?? name;
    if (!known) setAreas([...areas, area]);
    if (!chosen.includes(area)) setChosen([...chosen, area]);
    setOwn("");
  }

  async function finish() {
    const dayStart = fromClock(start);
    const dayEnd = fromEndClock(end);
    setProblem("");
    if (dayStart === null || dayEnd === null || dayEnd <= dayStart) {
      setTimeError(
        dayStart === null || dayEnd === null
          ? "Choose when your day starts and ends."
          : "Your day needs to end after it starts.",
      );
      return;
    }
    setTimeError("");
    setBusy(true);
    const outcome = await supabase().rpc("finish_setup", {
      day_start: dayStart,
      day_end: dayEnd,
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      area_names: areas.filter((area) => chosen.includes(area)),
    });
    if (!outcome.error) return router.replace("/today");
    setBusy(false);
    // The account was deleted on another device while this page was open.
    if (outcome.error.code === "23503") {
      await signOut();
      return router.replace("/sign-in");
    }
    setProblem(
      outcome.status === 0
        ? "No connection, so this is not saved. What you chose is still here."
        : "This did not save. Something went wrong on our side. What you chose is still here.",
    );
  }

  return (
    <AccountPage
      title="Set up your day"
      lead="You can change both of these later in Settings"
      focusTitle
    >
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void finish();
        }}
      >
        <div>
          <div className="hf-row">
            <Field
              label="My day starts at"
              type="time"
              className="hf-mono"
              value={start}
              onChange={(event) => setStart(event.target.value)}
            />
            <Field
              label="and ends at"
              type="time"
              className="hf-mono"
              value={end}
              aria-invalid={timeError ? true : undefined}
              aria-describedby={timeError ? "time-error" : undefined}
              onChange={(event) => setEnd(event.target.value)}
            />
          </div>
          {timeError && (
            <p className={styles.error} id="time-error" role="alert">
              {timeError}
            </p>
          )}
        </div>
        <fieldset className={styles.group}>
          <legend className="field-label">What fills your time, besides projects?</legend>
          <div className="hf-row hf-wrap">
            {areas.map((area) => (
              <button
                key={area}
                type="button"
                className={`hf-chip ${styles.chip}`}
                aria-pressed={chosen.includes(area)}
                onClick={() => toggle(area)}
              >
                {area}
              </button>
            ))}
          </div>
          <div className="hf-row">
            <div className="hf-field">
              <input
                aria-label="Your own area"
                placeholder="Add your own"
                autoComplete="off"
                maxLength={80}
                value={own}
                onChange={(event) => setOwn(event.target.value)}
                onKeyDown={(event) => {
                  // Enter adds the area instead of finishing the setup.
                  if (event.key === "Enter" && own.trim()) {
                    event.preventDefault();
                    addOwn();
                  }
                }}
              />
            </div>
            <button
              type="button"
              className={`hf-btn ${styles.beside}`}
              onClick={addOwn}
            >
              Add
            </button>
          </div>
        </fieldset>
        {problem && <Notice bad>{problem}</Notice>}
        <SubmitButton
          busy={busy}
          slow={slow}
          label="Plan my first day"
          busyLabel="Saving your answers"
        />
      </form>
    </AccountPage>
  );
}
