"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/lib/session";
import { useAppData } from "../app-data";
import { Areas } from "./areas";
import { WeekSettings } from "./week-settings";
import { DeleteAccount } from "./delete-account";
import styles from "./settings.module.css";

export function Settings() {
  const router = useRouter();
  const { user } = useAppData();
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <h1 className="page-title" tabIndex={-1}>Settings</h1>
      <div className={styles.sections}>
        <WeekSettings />
        <Areas />
        <section>
          <h2 className="hf-h2">Account</h2>
          <div className={styles.rows}>
            <div className="hf-item">
              <div className={`hf-grow ${styles.email}`}>{user.email}</div>
              <button
                type="button"
                className="hf-btn hf-btn-link"
                onClick={async () => {
                  await signOut();
                  router.replace("/sign-in");
                }}
              >
                Sign out
              </button>
            </div>
            <div className="hf-item">
              <div className="hf-grow">
                Delete account
                <p className="hf-small">Removes your account and everything in it</p>
              </div>
              <button
                type="button"
                className="hf-btn hf-btn-link"
                onClick={() => setDeleting(true)}
              >
                Delete account
              </button>
            </div>
          </div>
        </section>
      </div>
      {deleting && <DeleteAccount onClose={() => setDeleting(false)} />}
    </>
  );
}
