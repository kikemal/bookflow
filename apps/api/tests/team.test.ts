import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createFakeVerifier, createSeededRepository } from "./helpers.js";

const CLEANER_A = "33333333-3333-3333-3333-333333333333";
const OWNER_A = "token-owner-a";
const OWNER_B = "token-owner-b";

const tokens = {
  [OWNER_A]: { id: "owner-a", email: "owner-a@example.com", emailVerified: true },
  [OWNER_B]: { id: "owner-b", email: "owner-b@example.com", emailVerified: true },
  "token-cleaner-a": { id: "cleaner-a", email: "cleaner-a@example.com" },
  "token-customer-a": { id: "customer-a", email: "customer-a@example.com" },
  "token-new": {
    id: "new-user",
    email: "New.Cleaner@example.com",
    emailVerified: true,
  },
  "token-unverified": { id: "impostor", email: "new.cleaner@example.com" },
};

type Method = "get" | "post" | "put" | "patch" | "delete";

function setup() {
  const repository = createSeededRepository();
  const app = createApp({
    tokenVerifier: createFakeVerifier(tokens),
    authRepository: repository,
    catalogRepository: repository,
    bookingRepository: repository,
    teamRepository: repository,
  });
  const call = (token: string, method: Method, path: string, body?: object) => {
    const agent = request(app);
    const pending = agent[method](`/api/v1${path}`).set(
      "Authorization",
      `Bearer ${token}`,
    );
    return body ? pending.send(body) : pending;
  };
  return { app, repository, call };
}

function week(overrides: Record<number, object> = {}) {
  return Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    isOpen: weekday !== 0,
    start: weekday === 0 ? null : "08:00",
    end: weekday === 0 ? null : "17:00",
    ...overrides[weekday],
  }));
}

const newCleaner = {
  fullName: "New Cleaner",
  phone: "+251911000010",
  email: "new.cleaner@example.com",
};
const period = {
  startsAt: "2099-01-01T08:00:00+03:00",
  endsAt: "2099-01-02T08:00:00+03:00",
};

describe("team access", () => {
  const routes: [Method, string][] = [
    ["get", "/owner/cleaners"],
    ["post", "/owner/cleaners"],
    ["get", "/owner/business-hours"],
    ["put", "/owner/business-hours"],
    ["put", `/owner/cleaners/${CLEANER_A}/working-hours`],
    ["get", "/owner/bookings"],
  ];

  it.each(routes)("allows only owners to %s %s", async (method, path) => {
    const { app, call } = setup();
    expect((await request(app)[method](`/api/v1${path}`)).status).toBe(401);
    expect((await call("token-cleaner-a", method, path)).status).toBe(403);
    expect((await call("token-customer-a", method, path)).status).toBe(403);
  });

  it("hides another business's cleaner from every route", async () => {
    const { call, repository } = setup();
    const base = `/owner/cleaners/${CLEANER_A}`;
    const added = await call(OWNER_A, "post", `${base}/unavailability`, period);
    const before = structuredClone(repository.cleaners);

    const attempts = [
      call(OWNER_B, "get", base),
      call(OWNER_B, "patch", base, { fullName: "Hijacked" }),
      call(OWNER_B, "post", `${base}/deactivate`),
      call(OWNER_B, "get", `${base}/working-hours`),
      call(OWNER_B, "put", `${base}/working-hours`, { hours: week() }),
      call(OWNER_B, "get", `${base}/unavailability`),
      call(OWNER_B, "post", `${base}/unavailability`, period),
      call(OWNER_B, "delete", `${base}/unavailability/${added.body.unavailability.id}`),
    ];
    for (const response of await Promise.all(attempts)) {
      expect(response.status).toBe(404);
    }

    expect((await call(OWNER_B, "get", "/owner/cleaners")).body.cleaners).toEqual([]);
    expect(repository.cleaners).toEqual(before);
    expect(repository.cleanerHours.size).toBe(0);
    expect(repository.unavailability).toHaveLength(1);
  });
});

describe("cleaner management", () => {
  it("creates a cleaner in the owner's business and ignores client-supplied scope", async () => {
    const { call, repository } = setup();
    const created = await call(OWNER_A, "post", "/owner/cleaners", {
      ...newCleaner,
      businessId: "22222222-2222-2222-2222-222222222222",
      userId: "owner-b",
    });
    expect(created.status).toBe(201);
    expect(created.body.cleaner).toMatchObject({
      ...newCleaner,
      isActive: true,
      hasLogin: false,
    });
    expect(repository.cleaners.at(-1)).toMatchObject({
      businessId: "11111111-1111-1111-1111-111111111111",
      userId: null,
    });
  });

  it("validates input and rejects a duplicate active email", async () => {
    const { call } = setup();
    const invalid = await call(OWNER_A, "post", "/owner/cleaners", { fullName: "X" });
    expect(invalid.status).toBe(422);
    expect(
      (await call(OWNER_A, "patch", `/owner/cleaners/${CLEANER_A}`, {})).status,
    ).toBe(422);
    expect((await call(OWNER_A, "get", "/owner/cleaners/nope")).status).toBe(400);

    const duplicate = await call(OWNER_A, "post", "/owner/cleaners", {
      ...newCleaner,
      email: "Cleaner-A@example.com",
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("CLEANER_EMAIL_TAKEN");
  });

  it("ends access on deactivation and lets the email be added again", async () => {
    const { call } = setup();
    const base = `/owner/cleaners/${CLEANER_A}`;
    const result = await call(OWNER_A, "post", `${base}/deactivate`);
    expect(result.body.cleaner).toMatchObject({ isActive: false, hasLogin: false });
    expect((await call("token-cleaner-a", "get", "/me")).body.membership.role).toBe(
      "authenticated",
    );

    const edit = await call(OWNER_A, "patch", base, { fullName: "Changed" });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe("CLEANER_INACTIVE");

    const again = await call(OWNER_A, "post", "/owner/cleaners", {
      ...newCleaner,
      email: "cleaner-a@example.com",
    });
    expect(again.status).toBe(201);
  });
});

describe("cleaner login mapping", () => {
  it("links an account only when its email is verified", async () => {
    const { call } = setup();
    await call(OWNER_A, "post", "/owner/cleaners", newCleaner);

    const impostor = await call("token-unverified", "get", "/me");
    expect(impostor.body.membership.role).toBe("authenticated");

    const linked = await call("token-new", "get", "/me");
    expect(linked.body.membership).toMatchObject({
      role: "cleaner",
      businessId: "11111111-1111-1111-1111-111111111111",
    });
  });

  it("unlinks the old account when the owner changes the email", async () => {
    const { call } = setup();
    const base = `/owner/cleaners/${CLEANER_A}`;
    await call(OWNER_A, "patch", base, { phone: "+251911999999" });
    expect((await call("token-cleaner-a", "get", "/me")).body.membership.role).toBe(
      "cleaner",
    );
    await call(OWNER_A, "patch", base, { email: "someone.else@example.com" });
    expect((await call("token-cleaner-a", "get", "/me")).body.membership.role).toBe(
      "authenticated",
    );
  });

  it("does not turn an owner into a cleaner", async () => {
    const { call } = setup();
    await call(OWNER_A, "post", "/owner/cleaners", {
      ...newCleaner,
      email: "owner-b@example.com",
    });
    expect((await call(OWNER_B, "get", "/me")).body.membership.role).toBe("owner");
  });
});

describe("hours and unavailability", () => {
  it.each(["/owner/business-hours", `/owner/cleaners/${CLEANER_A}/working-hours`])(
    "reads and replaces %s",
    async (path) => {
      const { call } = setup();
      const initial = await call(OWNER_A, "get", path);
      expect(initial.body.hours).toHaveLength(7);
      expect(initial.body.hours.every((day: { isOpen: boolean }) => !day.isOpen)).toBe(
        true,
      );

      expect((await call(OWNER_A, "put", path, { hours: week() })).status).toBe(200);
      expect((await call(OWNER_A, "get", path)).body.hours).toEqual(week());

      for (const hours of [
        week().slice(1),
        week({ 1: { weekday: 2 } }),
        week({ 1: { start: "17:00", end: "08:00" } }),
        week({ 1: { start: "22:00", end: "22:00" } }),
        week({ 1: { start: null } }),
        week({ 1: { end: "24:00" } }),
      ]) {
        expect((await call(OWNER_A, "put", path, { hours })).status).toBe(422);
      }
      expect((await call(OWNER_A, "get", path)).body.hours).toEqual(week());
    },
  );

  it("adds, lists, and removes a cleaner's unavailable period", async () => {
    const { call } = setup();
    const path = `/owner/cleaners/${CLEANER_A}/unavailability`;
    const added = await call(OWNER_A, "post", path, { ...period, reason: "Leave" });
    expect(added.status).toBe(201);
    expect(added.body.unavailability).toMatchObject({
      startsAt: "2099-01-01T05:00:00.000Z",
      endsAt: "2099-01-02T05:00:00.000Z",
      reason: "Leave",
    });
    expect((await call(OWNER_A, "get", path)).body.unavailability).toHaveLength(1);

    const reversed = { startsAt: period.endsAt, endsAt: period.startsAt };
    expect((await call(OWNER_A, "post", path, reversed)).status).toBe(422);
    const noOffset = { ...period, startsAt: "2099-01-01T08:00:00" };
    expect((await call(OWNER_A, "post", path, noOffset)).status).toBe(422);

    const url = `${path}/${added.body.unavailability.id}`;
    expect((await call(OWNER_A, "delete", url)).status).toBe(204);
    expect((await call(OWNER_A, "delete", url)).status).toBe(404);
  });
});

describe("owner booking queue", () => {
  it("shows only the owner's bookings, soonest first, with contact details", async () => {
    const { app, call } = setup();
    const book = (hours: number) =>
      request(app)
        .post("/api/v1/bookings")
        .send({
          businessSlug: "sparkle-clean",
          serviceId: "55555555-5555-5555-5555-555555555555",
          preferredStartAt: new Date(Date.now() + hours * 3_600_000).toISOString(),
          customer: { fullName: "Example Customer", phone: "+251911000099" },
          serviceAddress: "Bole, Addis Ababa",
        });
    const later = (await book(72)).body.booking.id;
    const sooner = (await book(24)).body.booking.id;

    const list = await call(OWNER_A, "get", "/owner/bookings?status=pending");
    expect(list.body.bookings.map((item: { id: string }) => item.id)).toEqual([
      sooner,
      later,
    ]);
    expect(
      (await call(OWNER_A, "get", "/owner/bookings?status=confirmed")).body.bookings,
    ).toEqual([]);
    expect((await call(OWNER_A, "get", "/owner/bookings?status=x")).status).toBe(422);

    const detail = await call(OWNER_A, "get", `/owner/bookings/${sooner}`);
    expect(detail.body.booking).toMatchObject({
      customerPhone: "+251911000099",
      customerEmail: null,
      address: "Bole, Addis Ababa",
    });

    expect((await call(OWNER_B, "get", "/owner/bookings")).body.bookings).toEqual([]);
    expect((await call(OWNER_B, "get", `/owner/bookings/${sooner}`)).status).toBe(404);
  });
});
