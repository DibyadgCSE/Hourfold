"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { focusPageTitle } from "./focus";
import styles from "./toast.module.css";

type Toast = { id: number; text: string; undo?: () => void };
type Show = (text: string, undo?: () => void) => void;

const ToastContext = createContext<Show>(() => {});

/** Says what just changed. Pass `undo` when the change can be taken back. */
export const useToast = () => useContext(ToastContext);

const SHOWN_FOR = 10_000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [held, setHeld] = useState(false);
  const latestUndo = useRef<(() => void) | undefined>(undefined);
  const count = useRef(0);

  const show = useCallback<Show>((text, undo) => {
    latestUndo.current = undo;
    count.current += 1;
    setHeld(false);
    setToast({ id: count.current, text, undo });
  }, []);

  const undo = useCallback(() => {
    const action = latestUndo.current;
    latestUndo.current = undefined;
    setToast(null);
    action?.();
  }, []);

  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(() => setToast(null), SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [toast, held]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || event.shiftKey || event.altKey) return;
      if (!event.ctrlKey && !event.metaKey) return;
      if ((event.target as Element).closest?.("input, select, textarea, dialog")) return;
      if (!latestUndo.current) return;
      event.preventDefault();
      undo();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [undo]);

  const hold = useMemo(
    () => ({
      onMouseEnter: () => setHeld(true),
      onMouseLeave: () => setHeld(false),
      onFocus: () => setHeld(true),
      onBlur: () => setHeld(false),
    }),
    [],
  );

  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* Always in the page, so screen readers notice when its words change. */}
      <div className={styles.place} role="status">
        {toast && (
          <div className="hf-toast" {...hold}>
            <span key={toast.id}>{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  undo();
                  focusPageTitle();
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
