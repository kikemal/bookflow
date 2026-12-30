import { describe, expect, it } from "vitest";
import {
  authEmailErrorMessage,
  authRedirectPath,
  isFailedAuthRedirectHash,
  newPasswordErrorMessage,
  signUpErrorMessage,
  slugify,
} from "../lib/account";

describe("account helpers", () => {
  it("suggests slugs in the format the API accepts", () => {
    expect(slugify("Sparkle Clean")).toBe("sparkle-clean");
    expect(slugify("  Zoë's  Home & Office!  ")).toBe("zoes-home-office");
    expect(slugify("ንጹህ")).toBe("");
  });

  it("sends email links to the right page and ignores guest booking links", () => {
    expect(authRedirectPath("#access_token=a&type=signup")).toBe("/account");
    expect(authRedirectPath("#access_token=a&type=recovery")).toBe("/reset-password");
    expect(authRedirectPath("#error=access_denied&error_code=otp_expired")).toBe(
      "/account",
    );
    expect(isFailedAuthRedirectHash("#error_code=otp_expired")).toBe(true);
    expect(isFailedAuthRedirectHash("#access_token=a")).toBe(false);
    expect(authRedirectPath("#token=guest-token")).toBeNull();
    expect(authRedirectPath("#type=recovery")).toBeNull();
    expect(authRedirectPath("")).toBeNull();
  });

  it("does not show unknown provider errors to users", () => {
    const error = { code: "unexpected_failure", message: "internal detail" };
    for (const toMessage of [
      signUpErrorMessage,
      authEmailErrorMessage,
      newPasswordErrorMessage,
    ]) {
      expect(toMessage(error)).not.toContain("internal");
    }
  });
});
