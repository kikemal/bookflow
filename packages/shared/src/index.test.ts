import { describe, expect, it } from "vitest";
import {
  APP_NAME,
  isIanaTimezone,
  ownerBusinessUpdateSchema,
  ownerOnboardingSchema,
} from "./index.js";

describe("shared constants", () => {
  it("exposes the application name", () => {
    expect(APP_NAME).toBe("BookFlow");
  });
});

describe("business timezone", () => {
  const business = { name: "Nile Clean", slug: "nile-clean", phone: "+251911000099" };

  it("accepts timezone names and rejects unknown names and offsets", () => {
    expect(isIanaTimezone("Africa/Addis_Ababa")).toBe(true);
    expect(isIanaTimezone("UTC")).toBe(true);
    expect(isIanaTimezone("Africa/Atlantis")).toBe(false);
    expect(isIanaTimezone("+03:00")).toBe(false);
    expect(isIanaTimezone("")).toBe(false);
  });

  it("applies the default and validates both onboarding and updates", () => {
    expect(ownerOnboardingSchema.parse(business).timezone).toBe("Africa/Addis_Ababa");
    expect(
      ownerOnboardingSchema.safeParse({ ...business, timezone: "Nowhere" }).success,
    ).toBe(false);
    expect(ownerBusinessUpdateSchema.safeParse({ timezone: "Nowhere" }).success).toBe(
      false,
    );
  });
});
