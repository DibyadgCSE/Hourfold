import { describe, expect, it } from "vitest";
import { editTime } from "./typed-time";

/** Does what a browser does with these keys. "|" is the cursor, "[]" a selection. */
function press(start: string, keys: string[]) {
  let from = start.search(/[|[]/);
  let to = start.includes("[") ? start.indexOf("]") - 1 : from;
  let text = start.replace(/[|[\]]/g, "");
  for (const key of keys) {
    const deletes = key === "Backspace" || key === "Delete";
    if (deletes && from === to) {
      if (key === "Backspace") from = Math.max(0, from - 1);
      else to = Math.min(text.length, to + 1);
      // Nothing to delete, so the browser reports no change.
      if (from === to) continue;
    }
    const typed = deletes ? "" : key;
    const after = {
      text: text.slice(0, from) + typed + text.slice(to),
      cursor: from + typed.length,
    };
    const direction = key === "Delete" ? "forward" : "backward";
    const edited = editTime(text, after, deletes ? direction : null);
    text = edited.text;
    from = to = edited.cursor;
  }
  return `${text.slice(0, from)}|${text.slice(from)}`;
}

describe("typing a time", () => {
  it.each([
    ["1", "1|:"],
    ["13", "13:|"],
    ["131", "13:1|"],
    ["1310", "13:10|"],
    ["13105", "13:10|"],
    ["13:10", "13:10|"],
    ["1:30", "01:30|"],
    ["9", "09:|"],
    ["930", "09:30|"],
    ["24", "24:|"],
  ])("over a whole time, %j gives %j", (keys, result) => {
    expect(press("[08:00]", [...keys])).toBe(result);
    expect(press("|:", [...keys])).toBe(result);
  });

  it.each([
    ["1310", "13:10|"],
    ["930", "09:30|"],
    ["9.30", "09:30|"],
    ["1 pm", "08:00|"],
  ])("pasting %j gives %j", (pasted, result) => {
    expect(press("[08:00]", [pasted])).toBe(result);
  });

  it.each([
    ["1|:10", "3", "13:|10"],
    ["|:10", "9", "09:|10"],
    ["1[3]:10", "2", "12:|10"],
    ["13:[10]", "4", "13:4|"],
    ["13:1|", "5", "13:15|"],
    ["[13:]10", "5", "05:|10"],
    ["13|:10", ":", "13:|10"],
  ])("in %j, %j gives %j", (start, key, result) => {
    expect(press(start, [key])).toBe(result);
  });
});

describe("deleting a time", () => {
  it("goes past the colon and leaves it there", () => {
    const steps = [1, 2, 3, 4, 5].map((n) => press("13:10|", Array(n).fill("Backspace")));
    expect(steps).toEqual(["13:1|", "13:|", "1|:", "|:", "|:"]);
    const forward = [1, 2, 3, 4, 5].map((n) => press("|13:10", Array(n).fill("Delete")));
    expect(forward).toEqual(["|3:10", "|:10", ":|0", ":|", ":|"]);
  });

  it.each([
    ["[13:10]", "|:"],
    ["13[:10]", "13|:"],
    ["[13:]10", "|:10"],
    ["1[3:1]0", "1|:0"],
    ["13:[10]", "13:|"],
  ])("deleting the selection in %j gives %j", (start, result) => {
    expect(press(start, ["Backspace"])).toBe(result);
  });
});
