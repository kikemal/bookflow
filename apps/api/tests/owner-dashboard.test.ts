import { bookingStatuses } from "@bookflow/shared";
import { describe, expect, it } from "vitest";
import { at, day, setup } from "./booking-setup.js";

const nextDay = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000)
  .toISOString()
  .slice(0, 10);

describe("owner summary", () => {
  it("counts bookings by status, and only for that business", async () => {
    const { repository, get, post, book, approve } = setup();
    const summary = async (token = "owner-a") =>
      (await get(token, "/owner/summary")).body.bookings;
    const empty = {
      pending: 0,
      confirmed: 0,
      inProgress: 0,
      completed: 0,
      cancellationRequests: 0,
    };
    expect(await summary()).toEqual(empty);

    for (const status of [...bookingStatuses, "pending" as const]) {
      const { id } = await book();
      repository.bookings.find((item) => item.id === id)!.status = status;
    }
    const { id } = await book();
    await approve(id);
    await post("customer-a", `/customer/bookings/${id}/cancellation-requests`);

    expect(await summary()).toEqual({
      pending: 2,
      confirmed: 2,
      inProgress: 1,
      completed: 1,
      cancellationRequests: 1,
    });
    expect(await summary("owner-b")).toEqual(empty);

    await post("owner-a", `/owner/bookings/${id}/cancel`);
    expect(await summary()).toMatchObject({ confirmed: 1, cancellationRequests: 0 });
  });
});

describe("owner booking filters", () => {
  it("filters by whole days in the business timezone", async () => {
    const { get, book, approve } = setup();
    const list = async (query: string, token = "owner-a") =>
      (await get(token, `/owner/bookings?${query}`)).body.bookings.map(
        (booking: { id: string }) => booking.id,
      );
    // In UTC the first of these falls on the day before.
    const early = await book("customer-a", at("00:30"));
    const late = await book("customer-a", at("23:30"));
    const after = await book("customer-a", `${nextDay}T00:30:00+03:00`);

    expect(await list(`from=${day}&to=${day}`)).toEqual([early.id, late.id]);
    expect(await list(`from=${nextDay}`)).toEqual([after.id]);
    expect(await list(`to=${day}`)).toEqual([early.id, late.id]);
    expect(await list(`from=${day}`, "owner-b")).toEqual([]);

    // Once scheduled, the scheduled time decides the day.
    await approve(early.id, { scheduledStartAt: `${nextDay}T10:00:00+03:00` });
    expect(await list(`from=${day}&to=${day}`)).toEqual([late.id]);
    expect(await list(`from=${nextDay}&status=confirmed`)).toEqual([early.id]);
    expect(await list(`from=${nextDay}&status=pending`)).toEqual([after.id]);
  });

  it.each([
    "from=yesterday",
    "from=2027-02-30",
    "from=0000-01-01",
    "to=2027-01-15T10:00:00Z",
    "from=",
    "from=2027-02-02&to=2027-02-01",
  ])("rejects %s", async (query) => {
    const { get } = setup();
    const response = await get("owner-a", `/owner/bookings?${query}`);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
