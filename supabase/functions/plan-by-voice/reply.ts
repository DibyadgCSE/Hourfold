/** What the function and the app say to each other. Both import this file. */

/** One thing to plan, the way it was said. Null is what was not said. */
export type HeardBlock = {
  name: string;
  /** "2026-12-29" */
  date: string | null;
  /** "15:00" */
  start: string | null;
  end: string | null;
  minutes: number | null;
  lengthGiven: boolean;
};

export type VoiceReply = { heard: string; blocks: HeardBlock[] };

export type VoiceProblem =
  /** Voice is not switched on for this account. */
  | "not-allowed"
  | "too-long"
  /** This person's own limit for today. */
  | "daily-limit"
  /** Google's limit, which everyone shares. */
  | "busy"
  | "failed";

const MOST_BLOCKS = 12;
const LONGEST_NAME = 200;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const matching = (value: unknown, pattern: RegExp) =>
  typeof value === "string" && pattern.test(value) ? value : null;

/** Keeps only what has the right shape, because a model can answer anything. */
export function readReply(answer: unknown): VoiceReply | null {
  if (typeof answer !== "object" || answer === null) return null;
  const { heard, blocks } = answer as Record<string, unknown>;
  if (!Array.isArray(blocks)) return null;
  return {
    heard: text(heard),
    blocks: blocks.slice(0, MOST_BLOCKS).flatMap((block): HeardBlock[] => {
      if (typeof block !== "object" || block === null) return [];
      const { name, date, start, end, minutes, lengthGiven } = block as Record<string, unknown>;
      const clock = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
      if (!text(name)) return [];
      return [
        {
          name: text(name).slice(0, LONGEST_NAME),
          date: matching(date, /^\d{4}-\d{2}-\d{2}$/),
          start: matching(start, clock),
          end: matching(end, clock),
          minutes:
            typeof minutes === "number" && minutes >= 1 && minutes <= 1440
              ? Math.round(minutes)
              : null,
          lengthGiven: lengthGiven === true,
        },
      ];
    }),
  };
}
