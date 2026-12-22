import styles from "./landing.module.css";

function Step({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  /** A picture of the app, made of its own parts. */
  children: React.ReactNode;
}) {
  return (
    <section className={styles.step}>
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className={styles.picture} aria-hidden="true">
        {children}
      </div>
    </section>
  );
}

export function PlanStep() {
  return (
    <Step
      title="Plan it"
      text="Give each part of your day a block. Add a task from a project, or type whatever comes to mind."
    >
      <div className={`hf-planned ${styles.block}`}>
        <b>Draft chapter outline</b>
        <span className="hf-small">Thesis</span>
        <span className="hf-mono hf-end">09:00–11:00</span>
      </div>
      <div className={`hf-planned ${styles.block} ${styles.short}`}>
        <b>Reply to emails</b>
        <span className="hf-small">Admin</span>
        <span className="hf-mono hf-end">11:00–12:00</span>
      </div>
    </Step>
  );
}

export function RecordStep() {
  return (
    <Step
      title="Record it"
      text="Start a timer when you begin and stop when you finish. Forgot? Fill it in later, or change the times."
    >
      <div className={`hf-rec hf-on-blue ${styles.timer}`}>
        <div>
          <div className="hf-mono hf-timer">0:50:00</div>
          <div className={styles.timerName}>Build homepage</div>
          <div className="hf-small">Portfolio site, planned until 15:00</div>
        </div>
        <div className="hf-row">
          <span className="hf-btn">Stop</span>
          <span className="hf-btn hf-btn-ghost">Switch</span>
        </div>
      </div>
    </Step>
  );
}

const LONGEST = 120;

export function CompareStep() {
  return (
    <Step
      title="Compare the two"
      text="A report for each day and week opens with what stood out, then shows the hours behind it."
    >
      <div className={styles.finding}>Admin got 1h less than you planned</div>
      <div className="hf-compare">
        <b>Thesis</b>
        <span className="hf-bar">
          <u style={{ width: "100%" }}>
            <i style={{ width: `${(100 * 105) / LONGEST}%` }} />
          </u>
        </span>
        <span className={`hf-mono ${styles.figure}`}>1h 45m</span>
        <span className="hf-small">15m less</span>
      </div>
      <div className="hf-compare">
        <b>Admin</b>
        <span className="hf-bar">
          <u style={{ width: `${(100 * 60) / LONGEST}%` }} />
        </span>
        <span className={`hf-mono ${styles.figure}`}>0m</span>
        <span className="hf-small">1h less</span>
      </div>
      <div className="hf-compare">
        <b>Personal</b>
        <span className="hf-bar">
          <u style={{ width: `${(100 * 30) / LONGEST}%` }}>
            <i style={{ width: "100%" }} />
          </u>
          <i
            className="hf-over-part"
            style={{
              left: `calc(${(100 * 30) / LONGEST}% + 2px)`,
              width: `calc(${(100 * 10) / LONGEST}% - 2px)`,
            }}
          />
        </span>
        <span className={`hf-mono ${styles.figure}`}>40m</span>
        <span className="hf-small hf-over">10m more</span>
      </div>
    </Step>
  );
}

export function ProjectStep() {
  return (
    <Step
      title="Know what a project takes"
      text="Give a project tasks and a deadline. Every hour you record on it adds up in one place."
    >
      <div className={styles.project}>
        <div>
          <div className="project-name">Thesis</div>
          <div className="hf-small">Due Fri 29 Jan, 38 days left</div>
        </div>
        <div className={`hf-mono ${styles.total}`}>24h 30m</div>
      </div>
      <span className="hf-progress">
        <i style={{ width: "37.5%" }} />
      </span>
      <div className="hf-small">3 of 8 tasks done</div>
    </Step>
  );
}
