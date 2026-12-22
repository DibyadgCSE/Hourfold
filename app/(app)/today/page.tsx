import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "../loading-states";
import { Today } from "./today";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  // The day is in the address, which is only known in the browser.
  return (
    <Suspense fallback={<Loading />}>
      <Today />
    </Suspense>
  );
}
