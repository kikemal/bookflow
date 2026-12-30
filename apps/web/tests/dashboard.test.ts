import { describe, expect, it } from "vitest";
import { currencyDigits, toMinorUnits } from "../lib/booking";
import { bookingFilterQuery, readBookingFilters } from "../lib/booking-filters";

const read = (query: string) => readBookingFilters(new URLSearchParams(query));

describe("booking filters", () => {
  it("shows pending bookings unless the URL says otherwise", () => {
    expect(read("")).toEqual({ status: "pending", from: "", to: "" });
    expect(read("status=nonsense").status).toBe("pending");
    expect(read("status=in_progress").status).toBe("in_progress");
  });

  it("round-trips through the URL", () => {
    const filters = { status: "all", from: "2027-01-01", to: "2027-01-31" };
    expect(read(bookingFilterQuery(filters))).toEqual(filters);
  });

  it("asks the API for every status by leaving the filter out", () => {
    expect(bookingFilterQuery(read("status=all"), "api")).toBe("");
    expect(bookingFilterQuery(read("status=all&to=2027-01-31"), "api")).toBe(
      "?to=2027-01-31",
    );
    expect(bookingFilterQuery(read(""), "api")).toBe("?status=pending");
  });
});

describe("price input", () => {
  it("converts typed amounts to exact minor units", () => {
    expect(toMinorUnits("1200", "ETB")).toBe(120000);
    // 1.15 * 100 is not a whole number in floating point.
    expect(toMinorUnits("1.15", "USD")).toBe(115);
    expect(toMinorUnits("0.5", "USD")).toBe(50);
    expect(toMinorUnits("1200", "JPY")).toBe(1200);
    expect(currencyDigits("JPY")).toBe(0);
  });

  it("rejects amounts the currency cannot represent", () => {
    for (const [value, currency] of [
      ["", "USD"],
      ["-5", "USD"],
      ["1.155", "USD"],
      ["12.5", "JPY"],
      ["1e3", "USD"],
    ]) {
      expect(() => toMinorUnits(value, currency)).toThrow("valid price");
    }
  });
});
