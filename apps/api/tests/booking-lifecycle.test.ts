import { bookingStatuses, type BookingStatus } from "@bookflow/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { allowedTransitions } from "../src/modules/bookings/booking-transitions.js";
import { fitsHours } from "../src/modules/bookings/schedule.js";
import { createFakeVerifier, createSeededRepository } from "./helpers.js";

const BUSINESS_A = "11111111-1111-1111-1111-111111111111";
const BUSINESS_B = "22222222-2222-2222-2222-222222222222";
const CLEANER_A = "33333333-3333-3333-3333-333333333333";
const CLEANER_A2 = "33333333-3333-3333-3333-333333333334";
const CLEANER_B = "33333333-3333-3333-3333-333333333335";

const tokens = Object.fromEntries(
  ["owner-a", "owner-b", "cleaner-a", "customer-a", "customer-b"].map((id) => [
    id,
    { id, email: `${id}@example.com`, emailVerified: true },
  ]),
);

const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
/** A time in Addis Ababa, five days ahead. */
const at = (time: string) => `${day}T${time}:00+03:00`;

function week(start = "08:00", end = "17:00", closedDay?: number) {
  return Array.from({ length: 7 }, (_, index) =>
    index === closedDay
      ? { weekday: index, isOpen: false, start: null, end: null }
      : { weekday: index, isOpen: true, start, end },
  );
}

function setup() {
  const repository = createSeededRepository();
  const cleaner = { userId: null, phone: "+251911000020", email: null, isActive: true };
  repository.cleaners.push(
    { ...cleaner, id: CLEANER_A2, businessId: BUSINESS_A, fullName: "Cleaner A2" },
    { ...cleaner, id: CLEANER_B, businessId: BUSINESS_B, fullName: "Cleaner B" },
  );
  for (const businessId of [BUSINESS_A, BUSINESS_B]) {
    repository.businessHours.set(businessId, week());
  }
  for (const cleanerId of [CLEANER_A, CLEANER_A2, CLEANER_B]) {
    repository.cleanerHours.set(cleanerId, week());
  }
  const app = createApp({
    tokenVerifier: createFakeVerifier(tokens),
    authRepository: repository,
    catalogRepository: repository,
    bookingRepository: repository,
    teamRepository: repository,
  });
  const post = (token: string | null, path: string, body?: object) => {
    const pending = request(app).post(`/api/v1${path}`);
    if (token) pending.set("Authorization", `Bearer ${token}`);
    return body ? pending.send(body) : pending;
  };
  const get = (token: string, path: string) =>
    request(app).get(`/api/v1${path}`).set("Authorization", `Bearer ${token}`);
  const book = async (token: string | null = "customer-a", start = at("10:00")) => {
    const created = await post(token, "/bookings", {
      businessSlug: "sparkle-clean",
      serviceId: "55555555-5555-5555-5555-555555555555",
      preferredStartAt: start,
      customer: { fullName: "Example Customer", phone: "+251911000099" },
      serviceAddress: "Bole, Addis Ababa",
    });
    return {
      id: created.body.booking.id as string,
      token: created.body.guestAccessToken as string,
    };
  };
  const approve = (id: string, overrides: object = {}, token = "owner-a") =>
    post(token, `/owner/bookings/${id}/approve`, {
      cleanerId: CLEANER_A,
      scheduledStartAt: at("10:00"),
      ...overrides,
    });
  return { repository, app, post, get, book, approve };
}

describe("booking approval", () => {
  it("assigns the cleaner, derives the end time, and records history", async () => {
    const { repository, get, book, approve } = setup();
    const { id } = await book();
    // The end comes from the booking's snapshot, not the current service.
    repository.services[0].durationMinutes = 15;

    const approved = await approve(id, {
      scheduledStartAt: at("11:00"),
      scheduledEndAt: at("11:05"),
      status: "completed",
    });
    expect(approved.status).toBe(200);
    expect(approved.body.booking).toMatchObject({
      status: "confirmed",
      cleaner: { id: CLEANER_A, fullName: "Cleaner A" },
      preferredStartAt: new Date(at("10:00")).toISOString(),
      scheduledStartAt: new Date(at("11:00")).toISOString(),
      scheduledEndAt: new Date(at("13:00")).toISOString(),
    });
    expect(approved.body.history).toMatchObject([
      { fromStatus: null, toStatus: "pending", changedByRole: "customer" },
      { fromStatus: "pending", toStatus: "confirmed", changedByRole: "owner" },
    ]);

    const seen = (await get("customer-a", `/customer/bookings/${id}`)).body.booking;
    expect(seen).toMatchObject({
      status: "confirmed",
      canCancel: false,
      canRequestCancellation: true,
      scheduledStartAt: new Date(at("11:00")).toISOString(),
    });
    expect(seen.cleaner).toBeUndefined();
  });

  it("prevents overlap for one cleaner but allows back-to-back jobs", async () => {
    const { book, approve } = setup();
    const ids = [];
    for (let i = 0; i < 5; i += 1) ids.push((await book()).id);

    expect((await approve(ids[0])).status).toBe(200);
    const overlap = await approve(ids[1], { scheduledStartAt: at("11:59") });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe("SCHEDULE_CONFLICT");

    expect((await approve(ids[1], { scheduledStartAt: at("12:00") })).status).toBe(200);
    expect((await approve(ids[2], { scheduledStartAt: at("08:00") })).status).toBe(200);
    expect((await approve(ids[3], { cleanerId: CLEANER_A2 })).status).toBe(200);
  });

  it("frees the time when a confirmed booking is cancelled", async () => {
    const { post, book, approve } = setup();
    const first = await book();
    const second = await book();
    await approve(first.id);
    expect((await approve(second.id)).status).toBe(409);
    await post("owner-a", `/owner/bookings/${first.id}/cancel`);
    expect((await approve(second.id)).status).toBe(200);
  });

  it("enforces hours, unavailability, and a future start", async () => {
    const { repository, book, approve } = setup();
    const { id } = await book();
    const codeFor = async (overrides: object) => {
      const response = await approve(id, overrides);
      return `${response.status} ${response.body.error?.code}`;
    };

    const past = { scheduledStartAt: "2020-01-01T10:00:00+03:00" };
    expect(await codeFor(past)).toBe("422 SCHEDULE_IN_PAST");
    for (const time of ["07:59", "15:01", "23:00"]) {
      expect(await codeFor({ scheduledStartAt: at(time) })).toBe(
        "422 OUTSIDE_BUSINESS_HOURS",
      );
    }

    repository.cleanerHours.set(CLEANER_A, week("12:00", "17:00"));
    expect(await codeFor({})).toBe("422 OUTSIDE_CLEANER_HOURS");
    repository.cleanerHours.set(CLEANER_A, week("08:00", "17:00", weekday));
    expect(await codeFor({})).toBe("422 OUTSIDE_CLEANER_HOURS");
    repository.cleanerHours.delete(CLEANER_A);
    expect(await codeFor({})).toBe("422 OUTSIDE_CLEANER_HOURS");
    repository.cleanerHours.set(CLEANER_A, week());

    repository.businessHours.set(BUSINESS_A, week("08:00", "17:00", weekday));
    expect(await codeFor({})).toBe("422 OUTSIDE_BUSINESS_HOURS");
    repository.businessHours.set(BUSINESS_A, week());

    await repository.addUnavailability(BUSINESS_A, CLEANER_A, {
      startsAt: new Date(at("11:30")).toISOString(),
      endsAt: new Date(at("13:00")).toISOString(),
      reason: null,
    });
    expect(await codeFor({})).toBe("409 SCHEDULE_CONFLICT");
    expect(repository.bookings[0].status).toBe("pending");
    expect((await approve(id, { scheduledStartAt: at("13:00") })).status).toBe(200);
  });

  it("rejects cleaners who are inactive or from another business", async () => {
    const { repository, book, approve } = setup();
    const { id } = await book();
    const foreign = await approve(id, { cleanerId: CLEANER_B });
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe("CLEANER_NOT_FOUND");

    await repository.deactivateCleaner(BUSINESS_A, CLEANER_A);
    expect((await approve(id)).body.error.code).toBe("CLEANER_INACTIVE");

    expect((await approve(id, { cleanerId: "nope" })).status).toBe(422);
    expect((await approve(id, { scheduledStartAt: `${day}T10:00:00` })).status).toBe(
      422,
    );
    expect((await approve("nope")).status).toBe(400);
  });

  it("checks hours in the business timezone across a clock change", () => {
    // New York moves from 02:00 to 03:00 on 2027-03-14, a Sunday.
    const hours = [{ weekday: 0, isOpen: true, start: "01:00", end: "04:00" }];
    const start = Date.parse("2027-03-14T01:00:00-05:00");
    const fits = (minutes: number) =>
      fitsHours(hours, start, start + minutes * 60_000, "America/New_York");
    expect(fits(120)).toBe(true);
    expect(fits(121)).toBe(false);
  });
});

describe("status changes", () => {
  const actions = {
    approve: ["confirmed", { cleanerId: CLEANER_A, scheduledStartAt: at("10:00") }],
    reject: ["rejected", {}],
    cancel: ["cancelled", {}],
  } as const;
  const ownerAllowed: Record<keyof typeof actions, BookingStatus[]> = {
    approve: ["pending"],
    reject: ["pending"],
    cancel: ["pending", "confirmed"],
  };
  const cases = bookingStatuses.flatMap((from) =>
    (Object.keys(actions) as (keyof typeof actions)[]).map(
      (action) => [action, from] as const,
    ),
  );

  it.each(cases)("owner %s from %s", async (action, from) => {
    const { repository, post, book } = setup();
    const { id } = await book();
    repository.bookings[0].status = from;
    const [to, body] = actions[action];
    const response = await post("owner-a", `/owner/bookings/${id}/${action}`, body);

    if (ownerAllowed[action].includes(from)) {
      expect(response.status).toBe(200);
      expect(repository.bookings[0].status).toBe(to);
      expect(repository.history.at(-1)).toMatchObject({
        fromStatus: from,
        toStatus: to,
      });
    } else {
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("INVALID_BOOKING_TRANSITION");
      expect(repository.bookings[0].status).toBe(from);
      expect(repository.history).toHaveLength(1);
    }
  });

  it.each(bookingStatuses.filter((status) => status !== "confirmed"))(
    "customer cannot request cancellation of a %s booking",
    async (status) => {
      const { repository, post, book } = setup();
      const { id } = await book();
      repository.bookings[0].status = status;
      const path = `/customer/bookings/${id}/cancellation-requests`;
      const response = await post("customer-a", path);
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("CANCELLATION_REQUEST_NOT_ALLOWED");
      expect(repository.bookings[0].cancellationRequest).toBeNull();
    },
  );

  it("has no way out of a final status", () => {
    for (const status of ["completed", "rejected", "cancelled"] as const) {
      expect(allowedTransitions[status]).toEqual([]);
    }
  });

  it("shares optional reasons with the customer", async () => {
    const { get, post, book } = setup();
    const rejected = await book();
    const cancelled = await book();
    await post("owner-a", `/owner/bookings/${rejected.id}/reject`, {
      reason: "  Fully booked  ",
    });
    await post("owner-a", `/owner/bookings/${cancelled.id}/cancel`, { reason: "Ill" });

    const view = async (id: string) =>
      (await get("customer-a", `/customer/bookings/${id}`)).body.booking;
    expect((await view(rejected.id)).rejectionReason).toBe("Fully booked");
    expect((await view(cancelled.id)).cancellationReason).toBe("Ill");

    const long = await post("owner-a", `/owner/bookings/${rejected.id}/reject`, {
      reason: "x".repeat(501),
    });
    expect(long.status).toBe(422);
  });
});

describe("cancellation requests", () => {
  it("keeps the booking confirmed until the owner decides", async () => {
    const { get, post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    const ask = (reason?: string) =>
      post("customer-a", `/customer/bookings/${id}/cancellation-requests`, { reason });
    const decide = (decision: string, reason?: string) =>
      post("owner-a", `/owner/bookings/${id}/cancellation-decision`, {
        decision,
        reason,
      });

    expect((await decide("approve")).body.error.code).toBe(
      "NO_OPEN_CANCELLATION_REQUEST",
    );

    const asked = await ask("Travelling");
    expect(asked.status).toBe(201);
    expect(asked.body.booking).toMatchObject({
      status: "confirmed",
      canRequestCancellation: false,
      cancellationRequest: { status: "pending", reason: "Travelling" },
    });
    const twice = await ask();
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe("CANCELLATION_ALREADY_REQUESTED");

    expect((await decide("maybe")).status).toBe(422);
    const kept = await decide("reject", "Too late");
    expect(kept.body.booking).toMatchObject({
      status: "confirmed",
      cancellationRequest: { status: "rejected", decisionReason: "Too late" },
    });
    expect((await decide("approve")).status).toBe(409);

    expect((await ask()).status).toBe(201);
    const done = await decide("approve");
    expect(done.body.booking).toMatchObject({
      status: "cancelled",
      cancellationRequest: { status: "approved" },
    });
    expect(done.body.history.at(-1)).toMatchObject({
      fromStatus: "confirmed",
      toStatus: "cancelled",
      changedByRole: "owner",
    });
    const final = await get("customer-a", `/customer/bookings/${id}`);
    expect(final.body.booking.canRequestCancellation).toBe(false);
  });

  it("lets a guest request cancellation with the access token", async () => {
    const { post, book, approve } = setup();
    const guest = await book(null);
    await approve(guest.id);
    const path = "/guest-bookings/cancellation-requests";
    const denied = await post(null, path, { token: "not-a-real-guest-token-value" });
    expect(denied.status).toBe(404);
    const asked = await post(null, path, { token: guest.token, reason: "Moved" });
    expect(asked.status).toBe(201);
    expect(asked.body.booking.cancellationRequest.reason).toBe("Moved");
  });

  it("closes an open request when the owner cancels directly", async () => {
    const { post, book, approve } = setup();
    const { id } = await book();
    await approve(id);
    await post("customer-a", `/customer/bookings/${id}/cancellation-requests`);
    const cancelled = await post("owner-a", `/owner/bookings/${id}/cancel`);
    expect(cancelled.body.booking.cancellationRequest.status).toBe("approved");
  });
});

describe("booking action access", () => {
  const ownerActions = {
    approve: { cleanerId: CLEANER_B, scheduledStartAt: at("10:00") },
    reject: {},
    cancel: {},
    "cancellation-decision": { decision: "approve" },
  };

  it.each(Object.entries(ownerActions))(
    "limits %s to the owner of that business",
    async (action, body) => {
      const { repository, post, book } = setup();
      const { id } = await book();
      const path = `/owner/bookings/${id}/${action}`;
      expect((await post(null, path, body)).status).toBe(401);
      expect((await post("cleaner-a", path, body)).status).toBe(403);
      expect((await post("customer-a", path, body)).status).toBe(403);
      const foreign = await post("owner-b", path, body);
      expect(foreign.status).toBe(404);
      expect(foreign.body.error.code).toBe("BOOKING_NOT_FOUND");
      expect(repository.bookings[0].status).toBe("pending");
      expect(repository.history).toHaveLength(1);
    },
  );

  it("hides a booking from another customer's cancellation request", async () => {
    const { repository, post, book, approve } = setup();
    const { id } = await book("customer-a");
    await book("customer-b");
    await approve(id);
    const path = `/customer/bookings/${id}/cancellation-requests`;
    expect((await post("customer-b", path)).status).toBe(404);
    expect((await post(null, path)).status).toBe(401);
    expect(repository.bookings[0].cancellationRequest).toBeNull();
  });
});
