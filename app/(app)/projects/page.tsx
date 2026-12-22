import type { Metadata } from "next";
import { ComingSoon } from "../coming-soon";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <>
      <h1 className="page-title" tabIndex={-1}>Projects</h1>
      <ComingSoon text="Projects and their tasks come here in a later piece." />
    </>
  );
}
