/** Holds the place of a screen that a later piece of the plan builds. */
export function ComingSoon({ text }: { text: string }) {
  return (
    <section className="hf-panel" style={{ maxWidth: 560 }}>
      <p className="hf-lead">{text}</p>
    </section>
  );
}
