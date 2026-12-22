import { Logo } from "@/components/logo";
import { accountsReady } from "@/lib/supabase";
import { HeaderActions, StartActions } from "./landing/actions";
import styles from "./landing/landing.module.css";
import { SampleDay } from "./landing/sample-day";
import { CompareStep, PlanStep, ProjectStep, RecordStep } from "./landing/steps";

export default function LandingPage() {
  const seeHow = (
    <a className={`hf-btn hf-btn-ghost ${styles.large}`} href="#how">
      See how it works
    </a>
  );
  return (
    <div className={styles.page}>
      <div className={`hf-on-blue ${styles.band}`}>
        <header className={`${styles.width} ${styles.header}`}>
          <Logo height={24} onBlue />
          {accountsReady && (
            <nav className={styles.account} aria-label="Account">
              <HeaderActions />
            </nav>
          )}
        </header>
      </div>
      <main>
        <div className={styles.band}>
          <div className={`${styles.width} ${styles.hero}`}>
            <div className={`hf-on-blue ${styles.say}`}>
              <h1>See where your day really goes</h1>
              <p>
                Plan your day in blocks, record what you actually do, and compare the two
              </p>
              {accountsReady ? (
                <StartActions>{seeHow}</StartActions>
              ) : (
                <>
                  <div>{seeHow}</div>
                  <p>Accounts are not open yet</p>
                </>
              )}
            </div>
            <SampleDay />
          </div>
        </div>
        <section
          className={`${styles.width} ${styles.how}`}
          id="how"
          tabIndex={-1}
          aria-label="How it works"
        >
          <PlanStep />
          <RecordStep />
          <CompareStep />
          <ProjectStep />
          <dl className={styles.facts}>
            <div>
              <dt>On your phone and PC</dt>
              <dd>Plan at your desk, then start and stop the timer from your phone</dd>
            </div>
            <div>
              <dt>Made for one person</dt>
              <dd>Your own days and your own projects, with no team to set up</dd>
            </div>
            <div>
              <dt>For unplanned things too</dt>
              <dd>A long phone call counts, even when it was never in the plan</dd>
            </div>
          </dl>
        </section>
        {accountsReady && (
          <div className={`hf-on-blue ${styles.band}`}>
            <div className={`${styles.width} ${styles.end}`}>
              <h2>What will tomorrow look like?</h2>
              <StartActions />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
