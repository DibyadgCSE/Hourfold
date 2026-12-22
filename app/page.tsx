import { accountsReady } from "@/lib/supabase";
import { FrontActions } from "./front-actions";
import { MessagePage } from "./message-page";

// Holds the place of the landing page, which is the last piece of the plan.
export default function FrontPage() {
  return (
    <MessagePage
      title="Hourfold is being built"
      text="A day planner that shows what you planned next to what really happened."
    >
      {accountsReady && <FrontActions />}
    </MessagePage>
  );
}
