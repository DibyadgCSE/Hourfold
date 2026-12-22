import type { Metadata } from "next";
import { ComingSoon } from "../coming-soon";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <>
      <h1 className="page-title" tabIndex={-1}>Reports</h1>
      <ComingSoon text="Your day and week reports come here in a later piece." />
    </>
  );
}
