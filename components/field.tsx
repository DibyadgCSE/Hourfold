import { useId, type ComponentProps } from "react";

/** A label, one input and, when needed, a hint or an error. */
export function Field({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string } & ComponentProps<"input">) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div className="hf-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        {...input}
      />
      {error ? (
        <span className="hf-error" id={messageId} role="alert">
          {error}
        </span>
      ) : (
        hint && (
          <span className="hf-hint" id={messageId}>
            {hint}
          </span>
        )
      )}
    </div>
  );
}
