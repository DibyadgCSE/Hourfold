"use client";

import { useState, type ComponentProps } from "react";
import { readTyped } from "@/lib/time";
import { Field } from "./field";

/**
 * A time on the 24-hour clock. The browser's own time field shows AM and PM on
 * some devices, whatever the app does, and cannot hold 24:00.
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
  const [typed, setTyped] = useState<{ text: string; time: string } | null>(null);
  // What was typed counts until the form itself moves this time.
  const text = typed && typed.time === value ? typed.text : value;

  return (
    <Field
      {...field}
      className="hf-mono"
      type="text"
      // Four digits are enough, because this keyboard has no colon on iPhone.
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      value={text}
      onFocus={({ target }) => target.select()}
      onChange={({ target }) => {
        const time = readTyped(target.value, isEnd) ?? "";
        setTyped({ text: target.value, time });
        onChange(time);
      }}
      // Something that is no time stays, so it can be corrected.
      onBlur={() => {
        if (value) setTyped(null);
      }}
    />
  );
}
