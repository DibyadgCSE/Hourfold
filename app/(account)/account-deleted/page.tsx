import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "../account-page";

export const metadata: Metadata = { title: "Account deleted" };

export default function AccountDeletedPage() {
  return (
    <AccountPage
      title="Your account is deleted"
      lead="Everything you saved in Hourfold has been removed."
      focusTitle
    >
      <Link className="hf-btn hf-btn-form" href="/">
        Go to the front page
      </Link>
    </AccountPage>
  );
}
