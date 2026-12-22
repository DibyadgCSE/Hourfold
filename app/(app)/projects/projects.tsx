"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { dayWord, shortDay, type Day } from "@/lib/dates";
import { daysLeft, type ProjectView } from "@/lib/projects";
import { duration, toClock } from "@/lib/time";
import { useProjects } from "../day-store";
import { Loading, PartFailed } from "../loading-states";
import { ProjectDialog } from "./project-dialog";
import styles from "./projects.module.css";

export function Projects() {
  const { status, projects, dayNow, retry } = useProjects();
  const [isAdding, setIsAdding] = useState(false);
  const [showsFinished, setShowsFinished] = useState(false);
  const active = projects.filter(({ project }) => !project.finished_at);
  const finished = projects.filter(({ project }) => project.finished_at);
  const add = () => setIsAdding(true);

  return (
    <>
      <header className="hf-row">
        <h1 className={`page-title ${styles.title}`} tabIndex={-1}>
          Projects
        </h1>
        <button type="button" className="hf-btn" onClick={add}>
          <Icon name="plus" size={16} />
          New project
        </button>
      </header>
      {status === "loading" && <Loading />}
      {status === "failed" && <PartFailed what="your projects" onRetry={retry} />}
      {status === "loaded" && (
        <>
          {active.length > 0 ? (
            <ProjectList projects={active} today={dayNow.today} />
          ) : (
            <section className={`hf-panel ${styles.empty}`}>
              <div>
                <h2 className="hf-h2">
                  {finished.length ? "No open projects" : "No projects yet"}
                </h2>
                <p className="hf-small">
                  A project holds tasks, a deadline and all the time you spend on it.
                </p>
              </div>
              <button type="button" className="hf-btn hf-btn-main" onClick={add}>
                Create a project
              </button>
            </section>
          )}
          {finished.length > 0 && (
            <div>
              <button
                type="button"
                className={`hf-btn hf-btn-link ${styles.toggle}`}
                aria-expanded={showsFinished}
                onClick={() => setShowsFinished(!showsFinished)}
              >
                {showsFinished ? "Hide" : "Show"} {finished.length} finished{" "}
                {finished.length === 1 ? "project" : "projects"}
              </button>
              {showsFinished && <ProjectList projects={finished} today={dayNow.today} />}
            </div>
          )}
        </>
      )}
      {isAdding && <ProjectDialog project={null} onClose={() => setIsAdding(false)} />}
    </>
  );
}

function ProjectList({ projects, today }: { projects: ProjectView[]; today: Day }) {
  return (
    <ul className={`hf-panel ${styles.list}`}>
      {projects.map((view) => (
        <ProjectLine key={view.project.id} view={view} today={today} />
      ))}
    </ul>
  );
}

function ProjectLine({ view, today }: { view: ProjectView; today: Day }) {
  const { project, open, done, next, running, minutes, weekMinutes } = view;
  const count = open.length + done.length;
  const left = project.deadline && !project.finished_at && daysLeft(project.deadline, today);
  return (
    <li className={styles.line}>
      <div>
        {/* The link covers the whole line. */}
        <Link className={`project-name ${styles.name}`} href={`/project?id=${project.id}`}>
          {project.name}
        </Link>
        <div className={`hf-small ${running ? styles.live : ""}`}>
          {project.finished_at
            ? "Finished"
            : running
              ? `Recording: ${running}`
              : next
                ? `Next: ${next.name}, ${dayWord(next.day, today)} ${toClock(next.start)}`
                : "Nothing planned"}
        </div>
      </div>
      <div className={styles.deadline}>
        {project.deadline ? shortDay(project.deadline) : "No deadline"}
        {left && (
          <div className={`hf-small ${left.isLate ? "hf-over" : ""}`}>{left.words}</div>
        )}
      </div>
      <div className={styles.tasks}>
        {count ? (
          <>
            {done.length} of {count} done
            <span className="hf-progress" aria-hidden="true">
              <i style={{ width: `${(100 * done.length) / count}%` }} />
            </span>
          </>
        ) : (
          "No tasks yet"
        )}
      </div>
      <div className={styles.week}>
        <span className="hf-mono">{duration(Math.round(weekMinutes))}</span>
        <div className="hf-small">this week</div>
      </div>
      <div className={styles.total}>
        <span className="hf-mono hf-strong">{duration(Math.round(minutes))}</span>
        <div className="hf-small">total</div>
      </div>
    </li>
  );
}
