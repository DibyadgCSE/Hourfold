/** What a time box holds, and where the cursor is in it. */
export type Typed = { text: string; cursor: number };

/** A time box that nobody filled in yet. */
export const EMPTY = ":";

/**
 * Keeps the ":" in place while a time is typed or deleted. `after` is what the
 * browser made of the keystroke, and `cursor` is where that left the cursor.
 */
export function editTime(
  before: string,
  after: Typed,
  deleted: "backward" | "forward" | null = null,
): Typed {
  // Such as "1 pm", which would lose its meaning without the letters.
  if (/[^\d:.\s]/.test(after.text)) return { text: before, cursor: before.length };

  let left = after.text.slice(0, after.cursor);
  let right = after.text.slice(after.cursor);
  const colon = before.indexOf(":");
  if (deleted && after.text === before.replace(":", "")) {
    // Only the ":" was deleted, so what is on its other side goes instead.
    left = before.slice(0, deleted === "backward" ? Math.max(0, colon - 1) : colon + 1);
    right = before.slice(deleted === "backward" ? colon : colon + 2);
  }

  const digits = (text: string) => text.replace(/\D/g, "");
  const separator = /[:.]/;
  let hours: string;
  let minutes: string;
  /** How many digits are before the cursor, and on which side of the ":" it is. */
  let passed = digits(left).length;
  let inMinutes = separator.test(left);

  if (inMinutes) {
    const [first, ...rest] = left.split(separator);
    hours = digits(first!);
    minutes = digits(rest.join("")) + digits(right);
  } else if (separator.test(right)) {
    const [first, ...rest] = right.split(separator);
    hours = digits(left) + digits(first!);
    minutes = digits(rest.join(""));
    // Typing on after two digits goes on in the minutes.
    if (hours.length > 2 && !digits(first!)) {
      minutes = hours.slice(2) + minutes;
    }
  } else if (digits(right)) {
    hours = digits(left);
    minutes = digits(right);
  } else {
    // All of it was replaced: "930" is 9:30.
    const all = digits(left);
    const split = all.length === 3 ? 1 : 2;
    hours = all.slice(0, split);
    minutes = all.slice(split);
  }

  // No hour starts with 3 to 9, and a typed ":" ends an hour of one digit.
  const isWhole = !deleted && hours.length === 1 && (Number(hours) > 2 || inMinutes);
  if (isWhole) {
    hours = `0${hours}`;
    if (passed) passed += 1;
  }
  hours = hours.slice(0, 2);
  minutes = minutes.slice(0, 2);
  if (!deleted && passed >= 2 && hours.length === 2) inMinutes = true;
  if (passed > hours.length) inMinutes = true;

  const text = `${hours}:${minutes}`;
  return { text, cursor: Math.min(text.length, passed + (inMinutes ? 1 : 0)) };
}
