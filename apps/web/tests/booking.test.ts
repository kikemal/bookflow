import { describe, expect, it } from "vitest";
import {
  bookingOutcomeRows,
  formatBookingTime,
  formatMoney,
  guestBookingHref,
  tokenFromHash,
  utcToZonedInput,
  zonedInputToUtc,
} from "../lib/booking";

describe("booking helpers", () => {
  it("reads form input in the business timezone", () => {
    expect(zonedInputToUtc("2027-01-15T08:00", "Africa/Addis_Ababa")).toBe(
      "2027-01-15T05:00:00.000Z",
    );
    expect(zonedInputToUtc("2027-07-15T08:00", "America/New_York")).toBe(
      "2027-07-15T12:00:00.000Z",
    );
    expect(zonedInputToUtc("2027-01-15T08:00", "America/New_York")).toBe(
      "2027-01-15T13:00:00.000Z",
    );
  });

  it("fills the start time field in the business timezone", () => {
    for (const zone of ["Africa/Addis_Ababa", "America/New_York"]) {
      const iso = "2027-07-15T12:30:00.000Z";
      expect(zonedInputToUtc(utcToZonedInput(iso, zone), zone)).toBe(iso);
    }
    expect(utcToZonedInput("2027-01-15T22:00:00.000Z", "Africa/Addis_Ababa")).toBe(
      "2027-01-16T01:00",
    );
  });

  it("shows only the outcomes that apply", () => {
    const booking = {
      timezone: "Africa/Addis_Ababa",
      scheduledStartAt: null,
      scheduledEndAt: null,
      rejectionReason: null,
      cancellationReason: null,
      cancellationRequest: null,
    };
    expect(bookingOutcomeRows(booking)).toEqual([]);
    const request = {
      status: "rejected" as const,
      reason: null,
      decisionReason: "Too late",
      requestedAt: "2027-01-15T05:00:00.000Z",
      decidedAt: "2027-01-15T06:00:00.000Z",
    };
    expect(bookingOutcomeRows({ ...booking, cancellationRequest: request })).toEqual([
      ["Cancellation request", "Declined: Too late"],
    ]);
  });

  it("labels displayed times with the timezone", () => {
    const text = formatBookingTime("2027-01-15T05:00:00.000Z", "Africa/Addis_Ababa");
    expect(text).toContain("08:00");
    expect(text).toContain("Africa/Addis_Ababa");
  });

  it("formats minor units", () => {
    expect(formatMoney(120000, "USD")).toBe("$1,200.00");
    expect(formatMoney(1200, "JPY")).toBe("¥1,200");
  });

  it("carries the guest token in the URL fragment", () => {
    const url = new URL(guestBookingHref("abc_-123"), "http://localhost");
    expect(url.search).toBe("");
    expect(tokenFromHash(url.hash)).toBe("abc_-123");
  });
});
