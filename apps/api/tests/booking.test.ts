import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createFakeVerifier, createSeededRepository } from "./helpers.js";

const BUSINESS_A = "11111111-1111-1111-1111-111111111111";
const SERVICE_A = "55555555-5555-5555-5555-555555555555";

const tokens = {
  "token-owner-b": { id: "owner-b", email: "owner-b@example.com" },
  "token-customer-a": { id: "customer-a", email: "customer-a@example.com" },
  "token-customer-b": { id: "customer-b", email: "customer-b@example.com" },
};

function futureStart(hoursAhead: number) {
  return new Date(Date.now() + hoursAhead * 60 * 60 * 1000).toISOString();
}

function bookingPayload(overrides: Record<string, unknown> = {}) {
  return {
    businessSlug: "sparkle-clean",
    serviceId: "55555555-5555-5555-5555-555555555555",
    preferredStartAt: futureStart(24),
    customer: {
      fullName: "Example Customer",
      phone: "+251911000099",
      email: "guest@example.com",
    },
    serviceAddress: "Bole, Addis Ababa",
    instructions: "Ring the bell",
    priceMinor: 1,
    durationMinutes: 15,
    ...overrides,
  };
}

function createTestApp() {
  const repository = createSeededRepository();
  return {
    repository,
    app: createApp({
      tokenVerifier: createFakeVerifier(tokens),
      authRepository: repository,
      catalogRepository: repository,
      bookingRepository: repository,
    }),
  };
}

describe("customer booking flow", () => {
  it("creates a pending guest booking with server-side snapshots and a one-time token", async () => {
    const { app } = createTestApp();
    const response = await request(app).post("/api/v1/bookings").send(bookingPayload());

    expect(response.status).toBe(201);
    expect(response.body.booking.status).toBe("pending");
    expect(response.body.booking.priceMinor).toBe(120000);
    expect(response.body.booking.durationMinutes).toBe(120);
    expect(response.body.booking.currency).toBe("ETB");
    expect(response.body.guestAccessToken).toEqual(expect.any(String));
    expect(response.body.guestAccessToken.length).toBeGreaterThan(20);
  });

  it("rejects inactive services and starts outside the booking window", async () => {
    const { app } = createTestApp();
    const inactive = await request(app)
      .post("/api/v1/bookings")
      .send(
        bookingPayload({
          serviceId: "66666666-6666-6666-6666-666666666666",
        }),
      );
    const tooSoon = await request(app)
      .post("/api/v1/bookings")
      .send(bookingPayload({ preferredStartAt: futureStart(1) }));

    expect(inactive.status).toBe(404);
    expect(tooSoon.status).toBe(422);
    expect(tooSoon.body.error.code).toBe("BOOKING_WINDOW_INVALID");
  });

  it("lets a guest view and cancel only with the access token", async () => {
    const { app } = createTestApp();
    const created = await request(app).post("/api/v1/bookings").send(bookingPayload());
    const token = created.body.guestAccessToken as string;

    const denied = await request(app)
      .post("/api/v1/guest-bookings/access")
      .send({ token: "not-a-real-guest-token-value" });
    const viewed = await request(app)
      .post("/api/v1/guest-bookings/access")
      .send({ token });
    const cancelled = await request(app)
      .post("/api/v1/guest-bookings/cancel")
      .send({ token });

    expect(denied.status).toBe(404);
    expect(viewed.status).toBe(200);
    expect(viewed.body.booking.id).toBe(created.body.booking.id);
    expect(cancelled.body.booking.status).toBe("cancelled");
  });

  it("associates a signed-in customer and hides another customer's booking", async () => {
    const { app } = createTestApp();
    const created = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", "Bearer token-customer-a")
      .send(bookingPayload());

    expect(created.status).toBe(201);
    expect(created.body.guestAccessToken).toBeUndefined();

    const ownList = await request(app)
      .get("/api/v1/customer/bookings")
      .set("Authorization", "Bearer token-customer-a");
    const otherDetail = await request(app)
      .get(`/api/v1/customer/bookings/${created.body.booking.id}`)
      .set("Authorization", "Bearer token-customer-b");

    expect(ownList.body.bookings).toHaveLength(1);
    expect(otherDetail.status).toBe(404);
  });

  it("stores only a hash of the guest token, valid until 30 days after the visit", async () => {
    const { app, repository } = createTestApp();
    const response = await request(app).post("/api/v1/bookings").send(bookingPayload());
    const [access] = repository.guestAccess;

    expect(JSON.stringify(repository)).not.toContain(response.body.guestAccessToken);
    expect(access.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    const visitEnd = new Date(response.body.booking.preferredEndAt).getTime();
    expect(new Date(access.expiresAt).getTime() - visitEnd).toBe(30 * 86_400_000);
  });

  it("keeps snapshots after the service is edited and deactivated", async () => {
    const { app, repository } = createTestApp();
    const created = await request(app).post("/api/v1/bookings").send(bookingPayload());
    await repository.updateServiceForBusiness(BUSINESS_A, SERVICE_A, {
      name: "Renamed",
      priceMinor: 999,
      durationMinutes: 30,
    });
    await repository.deactivateServiceForBusiness(BUSINESS_A, SERVICE_A);

    const viewed = await request(app)
      .post("/api/v1/guest-bookings/access")
      .send({ token: created.body.guestAccessToken });
    expect(viewed.body.booking).toMatchObject({
      serviceName: "Home cleaning",
      priceMinor: 120000,
      durationMinutes: 120,
      timezone: "Africa/Addis_Ababa",
    });
  });

  it("normalizes offset times to UTC and rejects invalid input", async () => {
    const { app } = createTestApp();
    const instant = new Date(Math.floor(Date.now() / 1000) * 1000 + 48 * 3_600_000);
    const local = new Date(instant.getTime() + 3 * 3_600_000)
      .toISOString()
      .slice(0, 19);

    const ok = await request(app)
      .post("/api/v1/bookings")
      .send(bookingPayload({ preferredStartAt: `${local}+03:00` }));
    expect(ok.body.booking.preferredStartAt).toBe(instant.toISOString());

    for (const overrides of [
      { preferredStartAt: local },
      { preferredStartAt: futureStart(61 * 24) },
      { serviceAddress: "" },
      { customer: { fullName: "Example Customer" } },
    ]) {
      const bad = await request(app)
        .post("/api/v1/bookings")
        .send(bookingPayload(overrides));
      expect(bad.status).toBe(422);
    }

    const malformed = await request(app)
      .post("/api/v1/bookings")
      .set("Content-Type", "application/json")
      .send("{");
    expect(malformed.status).toBe(400);
  });

  it("rejects a service from another business and an invalid auth header", async () => {
    const { app, repository } = createTestApp();
    const crossTenant = await request(app)
      .post("/api/v1/bookings")
      .send(bookingPayload({ serviceId: "77777777-7777-7777-7777-777777777777" }));
    expect(crossTenant.status).toBe(404);

    for (const header of ["Bearer forged", "Basic abc"]) {
      const denied = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", header)
        .send(bookingPayload());
      expect(denied.status).toBe(401);
    }
    expect(repository.bookings).toHaveLength(0);
  });

  it("rejects expired and revoked guest tokens", async () => {
    const { app, repository } = createTestApp();
    const created = await request(app).post("/api/v1/bookings").send(bookingPayload());
    const token = created.body.guestAccessToken as string;
    const [access] = repository.guestAccess;
    const original = access.expiresAt;

    access.expiresAt = new Date(Date.now() - 1000).toISOString();
    expect(
      (await request(app).post("/api/v1/guest-bookings/access").send({ token })).status,
    ).toBe(404);

    access.expiresAt = original;
    access.revokedAt = new Date().toISOString();
    expect(
      (await request(app).post("/api/v1/guest-bookings/cancel").send({ token })).status,
    ).toBe(404);
    expect(repository.bookings[0].status).toBe("pending");
  });

  it("lets only the owning customer view and cancel a pending booking", async () => {
    const { app } = createTestApp();
    const create = (token: string) =>
      request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${token}`)
        .send(bookingPayload());
    const created = await create("token-customer-a");
    await create("token-customer-b");
    const url = `/api/v1/customer/bookings/${created.body.booking.id}`;

    expect((await request(app).get(url)).status).toBe(401);
    expect(
      (await request(app).get(url).set("Authorization", "Bearer token-customer-b"))
        .status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`${url}/cancel`)
          .set("Authorization", "Bearer token-customer-b")
      ).status,
    ).toBe(404);

    const auth = "Bearer token-customer-a";
    const detail = await request(app).get(url).set("Authorization", auth);
    expect(detail.body.booking.canCancel).toBe(true);
    const cancelled = await request(app)
      .post(`${url}/cancel`)
      .set("Authorization", auth);
    expect(cancelled.body.booking).toMatchObject({
      status: "cancelled",
      canCancel: false,
    });
    const again = await request(app).post(`${url}/cancel`).set("Authorization", auth);
    expect(again.status).toBe(409);

    const badId = await request(app)
      .get("/api/v1/customer/bookings/not-a-uuid")
      .set("Authorization", auth);
    expect(badId.status).toBe(400);
  });

  it.each(["confirmed", "rejected", "in_progress", "completed", "cancelled"] as const)(
    "refuses direct cancellation of a %s booking",
    async (status) => {
      const { app, repository } = createTestApp();
      const created = await request(app)
        .post("/api/v1/bookings")
        .send(bookingPayload());
      repository.bookings[0].status = status;
      const response = await request(app)
        .post("/api/v1/guest-bookings/cancel")
        .send({ token: created.body.guestAccessToken });
      expect(response.status).toBe(409);
      expect(repository.bookings[0].status).toBe(status);
    },
  );

  it("keeps bookings reachable for a signed-in owner who books as a customer", async () => {
    const { app } = createTestApp();
    await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", "Bearer token-owner-b")
      .send(bookingPayload());
    const list = await request(app)
      .get("/api/v1/customer/bookings")
      .set("Authorization", "Bearer token-owner-b");
    expect(list.body.bookings).toHaveLength(1);
  });

  it("rate limits guest access regardless of path casing", async () => {
    const { app } = createTestApp();
    for (let i = 0; i < 30; i += 1) {
      await request(app).post("/api/v1/guest-bookings/access").send({});
    }
    const limited = await request(app).post("/api/v1/GUEST-BOOKINGS/access").send({});
    expect(limited.status).toBe(429);
  });

  describe("production guest pepper", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("refuses guest bookings without a configured pepper", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("GUEST_TOKEN_PEPPER", "");
      const { app, repository } = createTestApp();
      const response = await request(app)
        .post("/api/v1/bookings")
        .send(bookingPayload());
      expect(response.status).toBe(503);
      expect(repository.bookings).toHaveLength(0);
    });
  });
});
