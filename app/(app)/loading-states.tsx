"use client";

import { useSlow } from "@/components/use-slow";

const Bone = ({ width = "100%", height }: { width?: string; height: number }) => (
  <span className="hf-bone" style={{ width, height, maxWidth: "100%" }} />
);

/** Still, plain shapes where the content will be. */
export function Loading() {
  const slow = useSlow(true);
  return (
    <div aria-busy="true" style={{ display: "grid", gap: 24 }}>
      <p className="hf-small" role="status">
        {slow ? "Still loading. Your connection seems slow." : "Loading"}
      </p>
      <div aria-hidden="true" style={{ display: "grid", gap: 24 }}>
        <div style={{ display: "grid", gap: 8 }}>
          <Bone width="240px" height={32} />
          <Bone width="180px" height={16} />
        </div>
        <div className="hf-panel" style={{ display: "grid", gap: 16 }}>
          {[44, 44, 44, 44].map((height, i) => (
            <Bone key={i} height={height} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <section
      className="hf-panel"
      role="alert"
      style={{ display: "grid", gap: 16, justifyItems: "start", maxWidth: 560 }}
    >
      <div>
        <h1 className="page-title" tabIndex={-1}>We could not load Hourfold</h1>
        <p className="hf-lead" style={{ paddingTop: 6 }}>
          Your connection may be down, or something went wrong on our side.
          Everything you saved is safe.
        </p>
      </div>
      <button type="button" className="hf-btn hf-btn-main" onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}

/** For one part of a screen, under a title that is already there. */
export function PartFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <section
      className="hf-panel"
      role="alert"
      style={{ display: "grid", gap: 16, justifyItems: "start" }}
    >
      <div>
        <h2 className="hf-h2">We could not load {what}</h2>
        <p className="hf-small">
          Your connection may be down, or something went wrong on our side.
          Everything you saved is safe.
        </p>
      </div>
      <button type="button" className="hf-btn hf-btn-main" onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}
