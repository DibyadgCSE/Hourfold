import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False when the site was built without a Supabase project to talk to. */
export const accountsReady = Boolean(url && key);

export const googleReady = process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN === "true";

let client: SupabaseClient | undefined;

export function supabase() {
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are not set",
    );
  }
  client ??= createClient(url, key, { auth: { flowType: "pkce" } });
  return client;
}
