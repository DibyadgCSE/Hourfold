"use client";

import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field } from "@/components/field";
import { focusPageTitle } from "@/components/focus";
import { useToast } from "@/components/toast";
import type { Area } from "@/lib/person-data";
import { supabase } from "@/lib/supabase";
import { useAppData } from "../app-data";
import { neverArrived, NOT_CONNECTED, SAVE_FAILED, useSave } from "../use-save";
import styles from "./settings.module.css";

const NAME_TAKEN = "23505";

export function Areas() {
  const { areas, setAreas } = useAppData();
  const save = useSave();
  const toast = useToast();
  const [editing, setEditing] = useState<Area | "new" | null>(null);

  const without = (id: string) => (current: Area[]) =>
    current.filter((area) => area.id !== id);
  const withArea = (area: Area) => (current: Area[]) =>
    [...current.filter(({ id }) => id !== area.id), area].sort(
      (a, b) => a.position - b.position,
    );
  const setArchived = (area: Area, archived: boolean) =>
    supabase()
      .from("areas")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", area.id);

  function remove(area: Area) {
    setAreas(without(area.id));
    focusPageTitle();
    void save({
      request: () => setArchived(area, true),
      rollBack: () => setAreas(withArea(area)),
      saved: `${area.name} removed. Time already recorded keeps its label.`,
      undo: () => bringBack(area),
    });
  }

  async function bringBack(area: Area) {
    const outcome = await setArchived(area, false);
    if (outcome.error?.code === NAME_TAKEN) {
      toast(`You already have another area called ${area.name}.`);
    } else if (outcome.error) {
      toast(neverArrived(outcome) ? NOT_CONNECTED : SAVE_FAILED);
    } else {
      setAreas(withArea(area));
      toast(`${area.name} is back`);
    }
  }

  return (
    <section>
      <h2 className="hf-h2">Areas</h2>
      <p className="hf-small">Labels for time that is not part of a project</p>
      <div className={styles.rows}>
        {areas.map((area) => (
          <div className="hf-item" key={area.id}>
            <div className={`hf-grow ${styles.name}`}>{area.name}</div>
            <button
              type="button"
              className="hf-btn hf-btn-link"
              aria-label={`Rename ${area.name}`}
              onClick={() => setEditing(area)}
            >
              Rename
            </button>
            <button
              type="button"
              className="hf-btn hf-btn-link"
              aria-label={`Remove ${area.name}`}
              onClick={() => remove(area)}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className={`hf-btn ${styles.add}`}
        onClick={() => setEditing("new")}
      >
        Add area
      </button>
      {editing && (
        <AreaDialog
          area={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function AreaDialog({ area, onClose }: { area: Area | null; onClose: () => void }) {
  const { areas, setAreas } = useAppData();
  const toast = useToast();
  const [name, setName] = useState(area?.name ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    const wanted = name.trim();
    if (!wanted) return setError("Give the area a name.");
    if (wanted === area?.name) return onClose();
    const taken = "You already have an area with that name.";
    if (
      areas.some(
        (other) =>
          other.id !== area?.id && other.name.toLowerCase() === wanted.toLowerCase(),
      )
    ) {
      return setError(taken);
    }

    setSaving(true);
    const saved: Area = area
      ? { ...area, name: wanted }
      : {
          id: crypto.randomUUID(),
          name: wanted,
          position: Math.max(-1, ...areas.map(({ position }) => position)) + 1,
        };
    const outcome = area
      ? await supabase().from("areas").update({ name: wanted }).eq("id", area.id)
      : await supabase().from("areas").insert(saved);
    setSaving(false);

    if (outcome.error?.code === NAME_TAKEN) return setError(taken);
    if (outcome.error) {
      const reason = neverArrived(outcome) ? NOT_CONNECTED : SAVE_FAILED;
      return setError(`${reason} What you typed is still here.`);
    }
    setAreas((current) =>
      area
        ? current.map((other) => (other.id === area.id ? saved : other))
        : [...current, saved],
    );
    toast(area ? `${area.name} is now ${wanted}` : `${wanted} added`);
    onClose();
  }

  return (
    <Dialog title={area ? "Rename area" : "New area"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!saving) void submit();
        }}
      >
        <Field
          label="Name"
          autoComplete="off"
          maxLength={80}
          value={name}
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
        />
        <button className="hf-btn hf-btn-main hf-btn-form" disabled={saving}>
          {saving ? "Saving" : "Save"}
        </button>
      </form>
    </Dialog>
  );
}
