import { AuthError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { googleReady } from "./supabase";

export type FormError = {
  /** The field the message belongs to, or "form" for the whole form. */
  where: "email" | "password" | "form";
  text: string;
};

export const MIN_PASSWORD = 8;

export function emailProblem(email: string): FormError | null {
  if (!email) return { where: "email", text: "Enter your email address." };
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) {
    return {
      where: "email",
      text: "This does not look like a full email address. Check the part after the @.",
    };
  }
  return null;
}

export function newPasswordProblem(password: string): FormError | null {
  const length = [...password].length;
  if (length >= MIN_PASSWORD) return null;
  return {
    where: "password",
    text: length
      ? `Use at least ${MIN_PASSWORD} characters. This one has ${length}.`
      : `Choose a password of at least ${MIN_PASSWORD} characters.`,
  };
}

const NO_CONNECTION =
  "No connection, so nothing was sent. Check your internet and try again.";
const OUR_SIDE =
  "Something went wrong on our side, so this did not go through. Try again in a moment.";

/** Says what went wrong in words, for an error from Supabase's sign-in service. */
export function authProblem(
  error: AuthError,
  onLine = navigator.onLine,
): FormError {
  if (isAuthRetryableFetchError(error)) {
    return { where: "form", text: error.status && onLine ? OUR_SIDE : NO_CONNECTION };
  }
  switch (error.code) {
    case "invalid_credentials":
      return {
        where: "password",
        text: googleReady
          ? "That email and password do not match. If you signed up with Google, use the Google button."
          : "That email and password do not match.",
      };
    case "email_address_invalid":
    case "validation_failed":
      return {
        where: "email",
        text: "This email address does not work here. Check it for typos.",
      };
    case "weak_password":
      return {
        where: "password",
        text: `This password is too easy to guess. Use at least ${MIN_PASSWORD} characters.`,
      };
    case "same_password":
      return {
        where: "password",
        text: "This is already your password. Choose a different one.",
      };
    case "over_email_send_rate_limit":
      return {
        where: "form",
        text: "We just sent an email. Wait a minute before you ask for another.",
      };
  }
  if (error.status === 429) {
    return {
      where: "form",
      text: "Too many tries. Wait a few minutes, then try again.",
    };
  }
  return { where: "form", text: OUR_SIDE };
}
