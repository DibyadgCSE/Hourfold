import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "../loading-states";
import { Reports } from "./reports";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  // The day or week is in the address, which is only known in the browser.
  return (
    <Suspense fallback={<Loading />}>
      <Reports />
    </Suspense>
  );
}
