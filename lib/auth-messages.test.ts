import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { authProblem, emailProblem, newPasswordProblem } from "./auth-messages";

describe("emailProblem", () => {
  it.each(["you@example.com", "a.b+c@mail.example.co.uk"])("accepts %s", (email) => {
    expect(emailProblem(email)).toBeNull();
  });

  it.each(["", "you", "you@example", "you@example.", "you @example.com", "@example.com"])(
    "refuses %j",
    (email) => {
      expect(emailProblem(email)?.where).toBe("email");
    },
  );
});

describe("newPasswordProblem", () => {
  it("says how long the password is", () => {
    expect(newPasswordProblem("12345")?.text).toContain("This one has 5.");
    expect(newPasswordProblem("12345678")).toBeNull();
  });
});

describe("authProblem", () => {
  it("tells a lost connection apart from a problem on our side", () => {
    const lost = new AuthRetryableFetchError("Failed to fetch", 0);
    const down = new AuthRetryableFetchError("Bad gateway", 502);
    expect(authProblem(lost, true).text).toMatch(/^No connection/);
    expect(authProblem(down, true).text).toMatch(/on our side/);
  });

  it("never shows an unknown error's own words", () => {
    const odd = new AuthApiError("relation does not exist", 500, "unexpected_failure");
    expect(authProblem(odd, true).text).not.toContain("relation");
  });
});
