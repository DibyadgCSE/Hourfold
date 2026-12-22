import { supabase } from "./supabase";

/**
 * The page a link in an email opens. Sent with each request, so the links do not
 * depend on the Site URL set in Supabase. The emails add the token to it.
 */
export function emailLink(page: "/confirm" | "/reset-password") {
  return `${location.origin}${page}`;
}

export function resendConfirmation(email: string) {
  return supabase().auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: emailLink("/confirm") },
  });
}
