"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import { LONGEST_RECORDING, startRecorder, type Recorder } from "@/lib/recorder";
import { agreeToVoice, askForPlans, hasAgreedToVoice } from "@/lib/voice";
import { draftFrom, type Draft } from "@/lib/voice-plan";
import type { VoiceProblem } from "@/supabase/functions/plan-by-voice/reply";
import { useAppData } from "./app-data";
import { useDayNow } from "./day-store";
import { useDialogs } from "./dialogs";
import { Heard, VoiceCheck } from "./voice-check";
import styles from "./voice-dialog.module.css";

type Problem =
  | VoiceProblem
  | "offline"
  /** The browser or the device does not let Hourfold listen. */
  | "blocked"
  | "no-microphone"
  | "not-started"
  | "silence"
  | "no-plan";

/** `next` is what helps most. Typing it is always possible. */
const problems: Record<Problem, { title: string; words: string; next?: "speak" | "send" }> = {
  blocked: {
    title: "The microphone is blocked",
    words: "Allow the microphone for Hourfold in the settings of your browser, then try again.",
    next: "speak",
  },
  "no-microphone": {
    title: "No microphone was found",
    words: "Connect a microphone, then try again.",
    next: "speak",
  },
  "not-started": {
    title: "The microphone did not start",
    words: "Another app may be using it. Close that app, then try again.",
    next: "speak",
  },
  silence: {
    title: "Nothing was heard",
    words: "Check that your microphone is on, then try again.",
    next: "speak",
  },
  "no-plan": {
    title: "No plan was found in that",
    words: "Say what you want to do, which day and what time.",
    next: "speak",
  },
  "too-long": {
    title: "That was too long",
    words: "Say it in less than a minute.",
    next: "speak",
  },
  offline: {
    title: "No connection",
    words: "Your recording is still here. Send it once you are back online.",
    next: "send",
  },
  failed: {
    title: "That did not work",
    words: "Something went wrong on our side. Your recording is still here.",
    next: "send",
  },
  busy: {
    title: "Voice is busy",
    words: "Google takes no more recordings right now. Try again later, or type your plan.",
    next: "send",
  },
  "daily-limit": {
    title: "No more voice today",
    words: "You can plan by voice 30 times a day. Until tomorrow, you can type your plans.",
  },
  "not-allowed": {
    title: "Voice is not switched on",
    words: "Your account cannot plan by voice yet. You can type your plan.",
  },
};

function problemOf(error: unknown): Problem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
  if (name === "NotFoundError") return "no-microphone";
  return "not-started";
}

type Step =
  | { at: "agree" }
  /** The browser may be asking whether Hourfold can listen. */
  | { at: "asking" }
  | { at: "listening" }
  | { at: "thinking" }
  | { at: "check"; heard: string; drafts: Draft[] }
  | { at: "problem"; problem: Problem; heard?: string; audio?: Blob };

/** Turns what someone says into blocks. Nothing is saved before they agree. */
export function VoiceDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAppData();
  const { today, minute } = useDayNow();
  const openDialog = useDialogs();
  const [step, setStep] = useState<Step>(() =>
    hasAgreedToVoice(user.id) ? { at: "asking" } : { at: "agree" },
  );
  const content = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const recorder = useRef<Recorder | null>(null);
  /** Ends whatever is going on. A new one for each try. */
  const going = useRef<AbortController | null>(null);

  /** Lets go of the microphone and of any answer that is still on its way. */
  function letGo() {
    going.current?.abort();
    recorder.current?.cancel();
    recorder.current = null;
  }

  function listen() {
    letGo();
    const { signal } = (going.current = new AbortController());
    startRecorder((level) =>
      box.current?.style.setProperty("--level", level.toFixed(2)),
    ).then(
      (started) => {
        // The window may be closed by the time the browser has its answer.
        if (signal.aborted) return started.cancel();
        recorder.current = started;
        setStep({ at: "listening" });
      },
      (error) => {
        if (!signal.aborted) setStep({ at: "problem", problem: problemOf(error) });
      },
    );
  }

  function speak() {
    setStep({ at: "asking" });
    listen();
  }

  async function finish() {
    const current = recorder.current;
    if (!current) return;
    recorder.current = null;
    const signal = going.current!.signal;
    setStep({ at: "thinking" });
    try {
      const { audio, isSilent } = await current.stop();
      if (signal.aborted) return;
      if (isSilent) setStep({ at: "problem", problem: "silence" });
      else await send(audio);
    } catch {
      if (!signal.aborted) setStep({ at: "problem", problem: "not-started" });
    }
  }

  async function send(audio: Blob) {
    const { signal } = (going.current = new AbortController());
    setStep({ at: "thinking" });
    const now = { today, minute };
    const { reply, problem } = await askForPlans(audio, now, signal);
    if (signal.aborted) return;
    if (!reply) return setStep({ at: "problem", problem, audio });
    const { heard, blocks } = reply;
    if (!blocks.length) {
      return setStep({ at: "problem", problem: heard ? "no-plan" : "silence", heard });
    }
    setStep({ at: "check", heard, drafts: blocks.map((block) => draftFrom(block, now)) });
  }

  useEffect(() => {
    if (step.at === "asking") listen();
    return letGo;
    // Only when it opens. From then on, buttons start it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // What had the focus is gone after each step.
  useEffect(() => {
    content.current?.closest("dialog")?.querySelector("h2")?.focus();
  }, [step.at]);

  const problem = step.at === "problem" ? problems[step.problem] : null;
  const audio = step.at === "problem" ? step.audio : undefined;
  const title =
    problem?.title ??
    (step.at === "check"
      ? "Is this right?"
      : step.at === "agree"
        ? "Before you speak"
        : "Plan by voice");

  return (
    <Dialog title={title} onClose={onClose}>
      <div ref={content} className={styles.content}>
        {step.at === "agree" && (
          <>
            <p>
              Say what you want to do and when, in Bangla or English. Google Gemini turns
              your recording into a plan, and you check it before anything is added.
            </p>
            <p>
              Hourfold does not keep the recording. Google may use it to improve its
              products, and people there may hear it, so leave out anything private.
            </p>
            <button
              type="button"
              className="hf-btn hf-btn-main hf-btn-form"
              onClick={() => {
                agreeToVoice(user.id);
                speak();
              }}
            >
              Start speaking
            </button>
          </>
        )}

        {(step.at === "asking" || step.at === "listening" || step.at === "thinking") && (
          <>
            {step.at !== "thinking" && (
              <p>Say what, which day and what time. You can say several at once.</p>
            )}
            <div className={styles.box} ref={box}>
              <div className={styles.fill} data-step={step.at}>
                <span className="hf-strong" role="status">
                  {step.at === "asking" && "Waiting for your microphone"}
                  {step.at === "listening" && "Listening"}
                  {step.at === "thinking" && "Working out your plan"}
                </span>
                {step.at === "listening" && <Listening onFull={() => void finish()} />}
              </div>
            </div>
            {step.at !== "thinking" && (
              <>
                <button
                  type="button"
                  className="hf-btn hf-btn-main hf-btn-form"
                  disabled={step.at === "asking"}
                  onClick={() => void finish()}
                >
                  Done
                </button>
                <p className="hf-small">
                  Google Gemini turns your recording into a plan. Hourfold does not keep the
                  recording.
                </p>
              </>
            )}
          </>
        )}

        {step.at === "check" && (
          <VoiceCheck
            heard={step.heard}
            found={step.drafts}
            onAgain={speak}
            onClose={onClose}
          />
        )}

        {step.at === "problem" && problem && (
          <>
            {step.heard && <Heard>{step.heard}</Heard>}
            <p>{problem.words}</p>
            <div className={styles.buttons}>
              <button
                type="button"
                className={`hf-btn hf-btn-form ${problem.next ? "" : "hf-btn-main"}`}
                onClick={() => openDialog({ kind: "add", day: today })}
              >
                Type it instead
              </button>
              {problem.next && (
                <button
                  type="button"
                  className="hf-btn hf-btn-main hf-btn-form"
                  onClick={() =>
                    problem.next === "send" && audio ? void send(audio) : speak()
                  }
                >
                  {problem.next === "send" && audio ? "Send again" : "Try again"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

const BARS = 28;

/** How loud it is, and how long it has been. Ends by itself after a minute. */
function Listening({ onFull }: { onFull: () => void }) {
  const [seconds, setSeconds] = useState(0);
  const full = useRef(onFull);
  useEffect(() => {
    full.current = onFull;
  });
  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => {
      const passed = Math.floor((performance.now() - start) / 1000);
      setSeconds(Math.min(passed, LONGEST_RECORDING));
      if (passed >= LONGEST_RECORDING) {
        clearInterval(timer);
        full.current();
      }
    }, 200);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <span className={styles.bars} aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      <span className="hf-mono" aria-hidden="true">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </span>
    </>
  );
}
