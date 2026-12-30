import { bookingStatuses, type BookingStatus } from "@bookflow/shared";
import { describe, expect, it } from "vitest";
import {
  at,
  BUSINESS_A,
  BUSINESS_B,
  CLEANER_A,
  CLEANER_A2,
  CLEANER_B,
  setup,
} from "./booking-setup.js";

const paid = { status: "paid", amountMinor: 120000, method: "cash" };

describe("cleaner jobs", () => {
  it("lists only the signed-in cleaner's jobs, soonest first", async () => {
    const { get, book, approve } = setup();
    const later = await book();
    const sooner = await book();
    const colleague = await book();
    await book();
    await approve(later.id, { scheduledStartAt: at("14:00") });
    await approve(sooner.id, { scheduledStartAt: at("09:00") });
    await approve(colleague.id, { cleanerId: CLEANER_A2 });

    const { jobs } = (await get("cleaner-a", "/cleaner/jobs")).body;
    expect(jobs.map((job: { id: string }) => job.id)).toEqual([sooner.id, later.id]);
    // The exact fields: no phone, email, price, or payment.
    expect(jobs[0]).toEqual({
      id: sooner.id,
      status: "confirmed",
      businessName: "Sparkle Clean",
      timezone: "Africa/Addis_Ababa",
      serviceName: "Home cleaning",
      scheduledStartAt: new Date(at("09:00")).toISOString(),
      scheduledEndAt: new Date(at("11:00")).toISOString(),
      durationMinutes: 120,
      customerName: "Example Customer",
      address: "Bole, Addis Ababa",
      instructions: null,
      cancellationRequested: false,
    });
  });

  it("hides jobs assigned to someone else and unassigned bookings", async () => {
    const { repository, get, post, book, approve } = setup();
    const colleague = await book();
    const pending = await book();
    await approve(colleague.id, { cleanerId: CLEANER_A2 });
    // A cleaner of another business, even with a matching cleaner id, finds nothing.
    repository.cleaners.find((item) => item.id === CLEANER_B)!.userId = "cleaner-b";
    const foreign = await book();
    await approve(foreign.id, { scheduledStartAt: at("08:00") });

    for (const [token, id] of [
      ["cleaner-a", colleague.id],
      ["cleaner-a", pending.id],
      ["cleaner-b", foreign.id],
    ]) {
      expect((await get(token, `/cleaner/jobs/${id}`)).status).toBe(404);
      for (const action of ["start", "complete"]) {
        const response = await post(token, `/cleaner/jobs/${id}/${action}`);
        expect(response.status).toBe(404);
        expect(response.body.error.code).toBe("JOB_NOT_FOUND");
      }
    }
    expect((await get("cleaner-b", "/cleaner/jobs")).body.jobs).toEqual([]);
    expect(repository.bookings.map((item) => item.status)).toEqual([
      "confirmed",
      "pending",
      "confirmed",
    ]);
  });

  it("allows only cleaners, and ends access on deactivation", async () => {
    const { repository, get, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    expect((await post(null, `/cleaner/jobs/${id}/start`)).status).toBe(401);
    for (const token of ["owner-a", "customer-a"]) {
      expect((await get(token, "/cleaner/jobs")).status).toBe(403);
      expect((await post(token, `/cleaner/jobs/${id}/start`)).status).toBe(403);
    }
    expect((await get("cleaner-a", "/cleaner/jobs/nope")).status).toBe(400);

    await repository.deactivateCleaner(BUSINESS_A, CLEANER_A);
    expect((await get("cleaner-a", "/cleaner/jobs")).status).toBe(403);
    expect(repository.bookings[0].status).toBe("confirmed");
  });

  it("moves a job to in progress and then completed, with history", async () => {
    const { repository, get, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);

    const early = await post("cleaner-a", `/cleaner/jobs/${id}/complete`);
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe("INVALID_BOOKING_TRANSITION");

    const started = await post("cleaner-a", `/cleaner/jobs/${id}/start`);
    expect(started.body.job.status).toBe("in_progress");
    expect((await post("owner-a", `/owner/bookings/${id}/cancel`)).status).toBe(409);
    const completed = await post("cleaner-a", `/cleaner/jobs/${id}/complete`);
    expect(completed.body.job.status).toBe("completed");

    const detail = await get("owner-a", `/owner/bookings/${id}`);
    expect(detail.body.history.slice(-2)).toMatchObject([
      { fromStatus: "confirmed", toStatus: "in_progress", changedByRole: "cleaner" },
      { fromStatus: "in_progress", toStatus: "completed", changedByRole: "cleaner" },
    ]);
    expect(repository.bookings[0].payment).toBeNull();
  });

  const allowedFrom: Record<string, BookingStatus> = {
    start: "confirmed",
    complete: "in_progress",
  };
  it.each(
    bookingStatuses.flatMap((from) => [
      ["start", from] as const,
      ["complete", from] as const,
    ]),
  )("cleaner %s from %s", async (action, from) => {
    const { repository, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    repository.bookings[0].status = from;
    const response = await post("cleaner-a", `/cleaner/jobs/${id}/${action}`);
    expect(response.status).toBe(allowedFrom[action] === from ? 200 : 409);
    if (allowedFrom[action] !== from) {
      expect(repository.bookings[0].status).toBe(from);
      expect(repository.history).toHaveLength(2);
    }
  });

  it("waits for the owner while a cancellation request is open", async () => {
    const { get, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    await post("customer-a", `/customer/bookings/${id}/cancellation-requests`);
    const { job } = (await get("cleaner-a", `/cleaner/jobs/${id}`)).body;
    expect(job.cancellationRequested).toBe(true);

    const blocked = await post("cleaner-a", `/cleaner/jobs/${id}/start`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("CANCELLATION_PENDING");

    await post("owner-a", `/owner/bookings/${id}/cancellation-decision`, {
      decision: "reject",
    });
    expect((await post("cleaner-a", `/cleaner/jobs/${id}/start`)).status).toBe(200);
  });
});

describe("offline payments", () => {
  it("records a payment using the booking's own price and currency", async () => {
    const { repository, get, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    // Later service changes must not affect what this booking costs.
    repository.services[0].priceMinor = 5;
    const response = await post("owner-a", `/owner/bookings/${id}/payment`, {
      ...paid,
      currency: "USD",
      paidAt: "2026-01-15T11:30:00+03:00",
    });
    expect(response.status).toBe(200);
    expect(response.body.booking).toMatchObject({
      status: "confirmed",
      payment: {
        status: "paid",
        amountMinor: 120000,
        currency: "ETB",
        method: "cash",
        paidAt: "2026-01-15T08:30:00.000Z",
      },
    });
    const seen = await get("customer-a", `/customer/bookings/${id}`);
    expect(seen.body.booking.payment).toBeUndefined();
  });

  it("rejects partial amounts, future dates, and invalid methods", async () => {
    const { repository, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    const codeFor = async (overrides: object) => {
      const body = { ...paid, ...overrides };
      const response = await post("owner-a", `/owner/bookings/${id}/payment`, body);
      return `${response.status} ${response.body.error?.code}`;
    };
    for (const amountMinor of [60000, 120001, 0]) {
      expect(await codeFor({ amountMinor })).toBe("422 PAYMENT_AMOUNT_MISMATCH");
    }
    expect(await codeFor({ paidAt: at("10:00") })).toBe("422 PAYMENT_DATE_IN_FUTURE");
    for (const overrides of [
      { method: "card" },
      { method: undefined },
      { amountMinor: 1.5 },
      { amountMinor: -1 },
      { status: "refunded" },
      { paidAt: "yesterday" },
    ]) {
      expect(await codeFor(overrides)).toBe("422 VALIDATION_ERROR");
    }
    expect(repository.bookings[0].payment).toBeNull();
  });

  it.each(bookingStatuses)("handles payment of a %s booking", async (status) => {
    const { repository, post, book } = setup();
    const { id } = await book();
    repository.bookings[0].status = status;
    const response = await post("owner-a", `/owner/bookings/${id}/payment`, paid);
    const allowed = ["confirmed", "in_progress", "completed"].includes(status);
    expect(response.status).toBe(allowed ? 200 : 409);
    if (!allowed) expect(response.body.error.code).toBe("PAYMENT_NOT_ALLOWED");
    expect(repository.bookings[0].status).toBe(status);
  });

  it("totals only recorded paid payments, and only for that business", async () => {
    const { repository, get, post, book, approve } = setup();
    const summary = async (token = "owner-a") =>
      (await get(token, "/owner/summary")).body.paid;
    const first = await book();
    const second = await book();
    await approve(first.id);
    await approve(second.id, { scheduledStartAt: at("13:00") });
    await post("cleaner-a", `/cleaner/jobs/${first.id}/start`);
    await post("cleaner-a", `/cleaner/jobs/${first.id}/complete`);
    // A completed job is not revenue until someone records the payment.
    expect(await summary()).toEqual([]);

    const pay = (id: string, body: object = paid) =>
      post("owner-a", `/owner/bookings/${id}/payment`, body);
    await pay(first.id);
    await pay(first.id, { ...paid, method: "bank_transfer" });
    expect(await summary()).toEqual([
      { currency: "ETB", amountMinor: 120000, count: 1 },
    ]);
    await pay(second.id);
    expect((await summary())[0]).toMatchObject({ amountMinor: 240000, count: 2 });
    expect(await summary("owner-b")).toEqual([]);

    // A refund after cancellation can be recorded, and leaves the total.
    await post("owner-a", `/owner/bookings/${second.id}/cancel`);
    const undone = await pay(second.id, { status: "unpaid" });
    expect(undone.body.booking.payment).toMatchObject({
      status: "unpaid",
      method: null,
      paidAt: null,
    });
    expect((await summary())[0]).toMatchObject({ amountMinor: 120000, count: 1 });

    repository.bookings[0].payment = null;
    const nothing = await pay(first.id, { status: "unpaid" });
    expect(nothing.body.error.code).toBe("NO_PAYMENT_RECORDED");
  });

  it("limits payments and totals to the owner of that business", async () => {
    const { repository, get, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    const path = `/owner/bookings/${id}/payment`;
    expect((await post(null, path, paid)).status).toBe(401);
    for (const token of ["cleaner-a", "customer-a"]) {
      expect((await post(token, path, paid)).status).toBe(403);
      expect((await get(token, "/owner/summary")).status).toBe(403);
    }
    const foreign = await post("owner-b", path, { ...paid, businessId: BUSINESS_B });
    expect(foreign.status).toBe(404);
    expect(repository.bookings[0].payment).toBeNull();
  });
});
