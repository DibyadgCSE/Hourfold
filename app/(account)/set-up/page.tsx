import type { Metadata } from "next";
import { SetUp } from "./set-up";

export const metadata: Metadata = { title: "Set up your day" };

export default function SetUpPage() {
  return <SetUp />;
}
