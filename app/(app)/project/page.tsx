import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "../loading-states";
import { Project } from "./project";

export const metadata: Metadata = { title: "Project" };

export default function ProjectPage() {
  // Which project is in the address, which is only known in the browser.
  return (
    <Suspense fallback={<Loading />}>
      <Project />
    </Suspense>
  );
}
