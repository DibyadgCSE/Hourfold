"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import { addDays, dayWord, isDay, shortDay, type Day } from "@/lib/dates";
import type { Span } from "@/lib/day-plan";
import { timesOn, type DayNow } from "@/lib/day-view";
import { duration, MINUTES_IN_DAY, toClock, toEndField, toField } from "@/lib/time";
import {
  clashOf,
  firstMinute,
  freeTimes,
  isOver,
  nextFree,
  plansAround,
  type Draft,
} from "@/lib/voice-plan";
import { useDayNow, useDayStore, weekOf } from "./day-store";
import {
  FormFailure,
  noLabel,
  readPlan,
  TimeRow,
  timesOf,
  useFormState,
  type TimeProblem,
  type Times,
} from "./form-fields";
import styles from "./voice-dialog.module.css";

type Edit = { id: string; name: string; day: string; times: Times };
type Problems = { name: string; day: string; time: TimeProblem };

const word = (day: Day, today: Day) => {
  const text = dayWord(day, today);
  if (text === shortDay(day)) return text;
  return `${text[0]!.toUpperCase()}${text.slice(1)}, ${shortDay(day)}`;
};

/** "21:30–01:00", also for a plan that began on the day before. */
const range = ({ start, end }: Span) =>
  `${toField(start + MINUTES_IN_DAY)}–${toEndField(end + MINUTES_IN_DAY)}`;

export function Heard({ children }: { children: string }) {
  return (
    <p className={styles.heard}>
      {/* An empty language, because it can be in either one or both. */}
      You said: <q lang="">{children}</q>
    </p>
  );
}

/** Shows what was understood. Only "Add" saves it. */
export function VoiceCheck({
  heard,
  found,
  onAgain,
  onClose,
}: {
  heard: string;
  found: Draft[];
  onAgain: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const path = usePathname();
  const { rows, weeks, ensureWeek, saveForm } = useDayStore();
  const now = useDayNow();
  const [drafts, setDrafts] = useState(found);
  const [edit, setEdit] = useState<Edit | null>(null);
  const { form, problems, failure, busy, calm, refuse, run } =
    useFormState<Problems>(onClose);

  // A plan can run on from the day before, or into the day after.
  const needed = [
    ...new Set(
      drafts.flatMap(({ day }) => [weekOf(addDays(day, -1)), weekOf(addDays(day, 1))]),
    ),
  ].sort();
  const neededKey = needed.join();
  useEffect(() => neededKey.split(",").forEach(ensureWeek), [ensureWeek, neededKey]);
  const isLoading = needed.some((week) => !weeks[week]);
  const isUnknown = needed.some((week) => weeks[week] === "failed");

  /** What had the focus goes away with these. */
  function change(next: Draft[]) {
    calm();
    flushSync(() => setDrafts(next));
    form.current?.closest("dialog")?.querySelector("h2")?.focus();
  }
  const replace = (draft: Draft) =>
    drafts.map((other) => (other.id === draft.id ? draft : other));

  /** The drafts with what is typed now, or null when that cannot be right. */
  function readEdit(): Draft[] | null {
    if (!edit) return drafts;
    const old = drafts.find(({ id }) => id === edit.id)!;
    const wrong: Partial<Problems> = {};
    const name = edit.name.trim();
    if (!name) wrong.name = "Give it a name.";
    if (!isDay(edit.day)) wrong.day = "Pick a day.";
    const plan = readPlan(edit.times);
    if (plan.problem) wrong.time = plan.problem;
    if (plan.problem || Object.keys(wrong).length) {
      refuse(wrong);
      return null;
    }
    const { start, end } = plan;
    const isSame = old.time?.start === start && old.time.end === end;
    return replace({
      ...old,
      name,
      day: edit.day,
      time: { start, end },
      length: end - start,
      isGuessed: old.isGuessed && isSame,
    });
  }

  /** Closes the fields, and keeps what was typed. False when that cannot be. */
  function endEdit() {
    const next = readEdit();
    if (!next) return false;
    setEdit(null);
    change(next);
    return true;
  }

  function startEdit(draft: Draft) {
    if (edit && !endEdit()) return;
    const { id, name, day, time, length } = draft;
    flushSync(() =>
      setEdit({ id, name, day, times: time ? timesOf(time) : { from: "", to: "", length } }),
    );
    form.current?.querySelector("input")?.focus();
  }

  function remove(draft: Draft) {
    if (edit?.id === draft.id) setEdit(null);
    change(drafts.filter(({ id }) => id !== draft.id));
  }

  const plansBeside = (draft: Draft, others: Draft[]) => plansAround(draft.day, rows, others);

  /** Of two that were said for the same time, only the second one says so. */
  const clashIn = (list: Draft[], draft: Draft) =>
    draft.time && clashOf(draft.time, plansBeside(draft, list.slice(0, list.indexOf(draft))));

  function add() {
    const next = readEdit();
    if (!next) return;
    const edited = next.find(({ id }) => id === edit?.id);
    if (edited) {
      const isNewDay = edited.day !== drafts.find(({ id }) => id === edited.id)!.day;
      // Nobody has seen this one yet, so show it first.
      if (isNewDay || clashIn(next, edited)) return void endEdit();
    }
    const first = next[0]!;
    const count = `${next.length} blocks`;
    const isOne = next.length === 1;
    return run("main", async () => {
      const failed = await saveForm({
        changes: {
          blocks: next.map(({ id, name, day, time }) => ({
            id,
            name,
            day,
            plan_start: time!.start,
            plan_end: time!.end,
            ...noLabel,
          })),
        },
        saved: isOne
          ? `${first.name} planned for ${dayWord(first.day, now.today)} at ${toClock(first.time!.start)}`
          : `${count} added`,
        undone: isOne ? `${first.name} removed again` : `${count} removed again`,
      });
      if (!failed && path === "/today") {
        router.push(first.day === now.today ? "/today" : `/today?day=${first.day}`, {
          scroll: false,
        });
      }
      return failed;
    });
  }

  const needsTime = drafts.some(({ id, time }) => !time && id !== edit?.id);
  let label = drafts.length === 1 ? "Add block" : `Add ${drafts.length} blocks`;
  if (needsTime) label = "Pick a time first";
  else if (isLoading) label = "Checking your day";
  else if (busy) label = "Saving";

  return (
    <form
      ref={form}
      className={styles.content}
      noValidate
      onChange={calm}
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      {heard && <Heard>{heard}</Heard>}
      <ul className={styles.list}>
        {drafts.map((draft) => {
          const isEdited = edit?.id === draft.id;
          return (
            <li key={draft.id} className={`${styles.box} ${styles.card}`}>
              <div className={styles.head}>
                <div>
                  <b>{draft.name}</b>
                  <div className={styles.when}>{word(draft.day, now.today)}</div>
                  {draft.time && (
                    <div className={`hf-mono ${styles.when}`}>
                      {timesOn(draft.day, draft.time).from}–{timesOn(draft.day, draft.time).to}
                      , {duration(draft.length)}
                    </div>
                  )}
                </div>
                {!isEdited && (
                  <button
                    type="button"
                    className="hf-btn hf-btn-link"
                    aria-label={`Change ${draft.name}`}
                    onClick={() => startEdit(draft)}
                  >
                    Change
                  </button>
                )}
                {drafts.length > 1 && (
                  <button
                    type="button"
                    className="hf-btn hf-btn-link"
                    aria-label={`Remove ${draft.name}`}
                    onClick={() => remove(draft)}
                  >
                    Remove
                  </button>
                )}
              </div>
              {isEdited ? (
                <>
                  <Field
                    label="What"
                    autoComplete="off"
                    maxLength={200}
                    value={edit.name}
                    error={problems.name}
                    onChange={({ target }) => setEdit({ ...edit, name: target.value })}
                  />
                  <Field
                    label="Day"
                    type="date"
                    value={edit.day}
                    error={problems.day}
                    onChange={({ target }) => setEdit({ ...edit, day: target.value })}
                  />
                  <TimeRow
                    times={edit.times}
                    day={isDay(edit.day) ? edit.day : null}
                    onChange={(times) => setEdit({ ...edit, times })}
                    problem={problems.time}
                  />
                  <button type="button" className="hf-btn" onClick={endEdit}>
                    Keep changes
                  </button>
                </>
              ) : (
                <Notes
                  draft={draft}
                  clash={isLoading ? null : clashIn(drafts, draft)}
                  plans={plansBeside(draft, drafts.filter((other) => other !== draft))}
                  now={now}
                  isLoading={isLoading}
                  isUnknown={isUnknown}
                  onTime={(start) =>
                    change(replace({ ...draft, time: { start, end: start + draft.length } }))
                  }
                />
              )}
            </li>
          );
        })}
      </ul>
      {isUnknown && (
        <p className="hf-small">
          Your other plans did not load, so Hourfold cannot tell if these times are free.
        </p>
      )}
      <FormFailure>{failure}</FormFailure>
      <div className={styles.buttons}>
        <button
          type="button"
          className="hf-btn hf-btn-form"
          disabled={busy !== null}
          onClick={onAgain}
        >
          Say it again
        </button>
        <button
          className="hf-btn hf-btn-main hf-btn-form"
          disabled={busy !== null || isLoading || needsTime}
        >
          {label}
        </button>
      </div>
    </form>
  );
}

/** What the person should know or choose about one draft. */
function Notes({
  draft,
  clash,
  plans,
  now,
  isLoading,
  isUnknown,
  onTime,
}: {
  draft: Draft;
  clash: ReturnType<typeof clashOf>;
  /** What it has to fit between. */
  plans: ReturnType<typeof plansAround>;
  now: DayNow;
  isLoading: boolean;
  isUnknown: boolean;
  onTime: (start: number) => void;
}) {
  const { day, time, length } = draft;
  if (!time) {
    if (isLoading) return <p className="hf-small">Looking for free times</p>;
    const times = isUnknown ? [] : freeTimes(day, length, plans, now);
    return (
      <div>
        <div className="hf-strong">What time?</div>
        {times.length ? (
          <>
            <p className="hf-small">
              These times are free {dayWord(day, now.today)}. For another time, press Change.
            </p>
            <div className={styles.times}>
              {times.map((start) => (
                <button
                  key={start}
                  type="button"
                  className="hf-chip hf-mono"
                  onClick={() => onTime(start)}
                >
                  {toClock(start)}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="hf-small">Press Change to fill in a time.</p>
        )}
      </div>
    );
  }
  const first = firstMinute(day, now);
  const free =
    clash && !isUnknown && first !== null
      ? nextFree(Math.max(first, clash.end), length, plans)
      : null;
  return (
    <>
      {draft.isGuessed && (
        <p className="hf-small">You gave no length, so this is 1 hour.</p>
      )}
      {isOver(draft, now) && (
        <p className="hf-notice hf-notice-bad">This time has already passed.</p>
      )}
      {clash && (
        <div className="hf-notice hf-notice-bad hf-notice-row">
          <div>
            {clash.name} is at that time, {range(clash)}.
          </div>
          {free !== null && (
            <button
              type="button"
              className="hf-btn hf-btn-small"
              onClick={() => onTime(free)}
            >
              Move to {toClock(free)}
            </button>
          )}
        </div>
      )}
    </>
  );
}
