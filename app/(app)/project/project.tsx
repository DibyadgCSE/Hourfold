"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { now } from "@/lib/clock";
import { shortDay, type Day } from "@/lib/dates";
import { daysLeft, type ProjectView } from "@/lib/projects";
import { duration } from "@/lib/time";
import { useDayStore, useProjects } from "../day-store";
import { Loading, PartFailed } from "../loading-states";
import { ProjectDialog } from "../projects/project-dialog";
import styles from "./project.module.css";
import { RecordedTime } from "./recorded-time";
import { Tasks } from "./tasks";
import { WeekColumns } from "./week-columns";

export function Project() {
  const id = useSearchParams().get("id");
  const { status, projects, dayNow, retry } = useProjects();
  const view = projects.find(({ project }) => project.id === id);

  const back = (
    <div>
      <Link className={`hf-btn hf-btn-link ${styles.back}`} href="/projects">
        <Icon name="previous" size={16} />
        All projects
      </Link>
    </div>
  );
  if (status === "loading") return <Loading />;
  if (status === "failed" || !view) {
    return (
      <>
        <header className={styles.header}>
          {back}
          <h1 className="page-title" tabIndex={-1}>
            {view?.project.name ?? "Project"}
          </h1>
        </header>
        {status === "failed" ? (
          <PartFailed what="this project" onRetry={retry} />
        ) : (
          <section className="hf-panel">
            <h2 className="hf-h2">This project is not here</h2>
            <p className="hf-small">
              It may have been deleted. All your other projects are still there.
            </p>
          </section>
        )}
      </>
    );
  }
  return (
    <>
      <Header view={view}>{back}</Header>
      <Stats view={view} today={dayNow.today} />
      <div className={styles.columns}>
        <Tasks key={view.project.id} view={view} today={dayNow.today} />
        <aside className={styles.aside} aria-label="Time on this project">
          <WeekColumns week={view.week} today={dayNow.today} />
          <RecordedTime sessions={view.sessions} today={dayNow.today} />
        </aside>
      </div>
    </>
  );
}

function Header({ view, children }: { view: ProjectView; children: React.ReactNode }) {
  const { project } = view;
  const { save } = useDayStore();
  const [isEditing, setIsEditing] = useState(false);
  const isFinished = project.finished_at !== null;

  const toggleFinished = () =>
    void save({
      changes: {
        projects: [
          {
            id: project.id,
            finished_at: isFinished ? null : new Date(now()).toISOString(),
          },
        ],
      },
      saved: `${project.name} ${isFinished ? "reopened" : "finished"}`,
      undone: `${project.name} ${isFinished ? "is finished again" : "is open again"}`,
    });

  return (
    <header className={styles.header}>
      {children}
      <div className="hf-row hf-wrap">
        <h1 className={`page-title ${styles.title}`} tabIndex={-1}>
          {project.name}
        </h1>
        <button type="button" className="hf-btn" onClick={() => setIsEditing(true)}>
          Edit
        </button>
        <button type="button" className="hf-btn" onClick={toggleFinished}>
          {isFinished ? "Reopen" : "Finish project"}
        </button>
      </div>
      {isEditing && (
        <ProjectDialog project={project} onClose={() => setIsEditing(false)} />
      )}
    </header>
  );
}

function Stats({ view, today }: { view: ProjectView; today: Day }) {
  const { project, open, done, minutes, weekMinutes } = view;
  const count = open.length + done.length;
  const left = project.deadline && !project.finished_at && daysLeft(project.deadline, today);
  return (
    <div className="hf-stats">
      <div>
        <div className="hf-small">Deadline</div>
        <div className="hf-stat">
          {project.deadline ? shortDay(project.deadline) : "None"}
        </div>
        {left && (
          <div className={`hf-small ${left.isLate ? "hf-over" : ""}`}>{left.words}</div>
        )}
      </div>
      <div>
        <div className="hf-small">Total time</div>
        <div className="hf-stat hf-mono">{duration(Math.round(minutes))}</div>
      </div>
      <div>
        <div className="hf-small">This week</div>
        <div className="hf-stat hf-mono">{duration(Math.round(weekMinutes))}</div>
      </div>
      <div>
        <div className="hf-small">Tasks done</div>
        <div className="hf-stat">
          {done.length} of {count}
        </div>
        {count > 0 && (
          <span className={`hf-progress ${styles.progress}`} aria-hidden="true">
            <i style={{ width: `${(100 * done.length) / count}%` }} />
          </span>
        )}
      </div>
    </div>
  );
}
