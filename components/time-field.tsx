"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { readTyped } from "@/lib/time";
import { editTime, EMPTY, type Typed } from "@/lib/typed-time";
import { Field } from "./field";

/**
 * A time on the 24-hour clock. The browser's own time field shows AM and PM on
 * some devices, whatever the app does, and cannot hold 24:00. The ":" always
 * stays, so only the digits are typed.
 */
export function TimeField({
  value,
  isEnd = false,
  onChange,
  ...field
}: Omit<ComponentProps<typeof Field>, "value" | "onChange" | "type"> & {
  /** "09:30", or empty while no time can be read from what was typed. */
  value: string;
  /** Says when something ends, so midnight is 24:00. */
  isEnd?: boolean;
  onChange: (value: string) => void;
}) {
  const [typed, setTyped] = useState<(Typed & { time: string }) | null>(null);
  // What was typed counts until the form itself moves this time.
  const text = typed && typed.time === value ? typed.text : value || EMPTY;

  // Changing what the browser typed moves its cursor to the end.
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (typed && document.activeElement === input.current) {
      input.current?.setSelectionRange(typed.cursor, typed.cursor);
    }
  }, [typed]);

  return (
    <Field
      {...field}
      ref={input}
      className="hf-mono"
      type="text"
      // This keyboard has no colon on iPhone, and none is needed.
      inputMode="numeric"
      autoComplete="off"
      value={text}
      onFocus={({ target }) => target.select()}
      onChange={({ target, nativeEvent }) => {
        const { inputType = "" } = nativeEvent as InputEvent;
        const edited = editTime(
          text,
          { text: target.value, cursor: target.selectionStart ?? target.value.length },
          inputType.startsWith("delete")
            ? inputType.endsWith("Forward")
              ? "forward"
              : "backward"
            : null,
        );
        const time = readTyped(edited.text, isEnd) ?? "";
        setTyped({ ...edited, time });
        onChange(time);
      }}
      // Something that is no time stays, so it can be corrected.
      onBlur={() => {
        if (value) setTyped(null);
      }}
    />
  );
}
