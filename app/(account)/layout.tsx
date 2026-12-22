import Link from "next/link";
import { accountsReady } from "@/lib/supabase";
import { AccountPage } from "./account-page";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  if (accountsReady) return children;
  return (
    <AccountPage
      title="Accounts are not open yet"
      lead="Hourfold is still being built. Come back soon."
    >
      <Link className="hf-btn hf-btn-form" href="/">
        Go to the front page
      </Link>
    </AccountPage>
  );
}
