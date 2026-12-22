import type { Metadata } from "next";
import { MessagePage } from "./message-page";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <MessagePage
      title="We could not find that page"
      text="The address may have a typo, or the page may have moved."
      link={{ href: "/", label: "Go to Hourfold" }}
    />
  );
}
