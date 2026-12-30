import { describe, expect, it } from "vitest";
import {
  isAuthRedirectHash,
  isFailedAuthRedirectHash,
  signUpErrorMessage,
  slugify,
} from "../lib/account";

describe("account helpers", () => {
  it("suggests slugs in the format the API accepts", () => {
    expect(slugify("Sparkle Clean")).toBe("sparkle-clean");
    expect(slugify("  Zoë's  Home & Office!  ")).toBe("zoes-home-office");
    expect(slugify("ንጹህ")).toBe("");
  });

  it("recognizes confirmation links but not guest booking links", () => {
    expect(isAuthRedirectHash("#access_token=a&type=signup")).toBe(true);
    expect(isAuthRedirectHash("#error=access_denied&error_code=otp_expired")).toBe(
      true,
    );
    expect(isFailedAuthRedirectHash("#error_code=otp_expired")).toBe(true);
    expect(isFailedAuthRedirectHash("#access_token=a")).toBe(false);
    expect(isAuthRedirectHash("#token=guest-token")).toBe(false);
    expect(isAuthRedirectHash("")).toBe(false);
  });

  it("does not show unknown provider errors to users", () => {
    expect(signUpErrorMessage({ message: "internal detail" })).not.toContain(
      "internal",
    );
  });
});
