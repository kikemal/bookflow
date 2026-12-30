import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createFakeVerifier, createSeededRepository } from "./helpers.js";

const tokens = {
  "token-owner-a": { id: "owner-a", email: "owner-a@example.com" },
  "token-owner-b": { id: "owner-b", email: "owner-b@example.com" },
  "token-cleaner-a": { id: "cleaner-a", email: "cleaner-a@example.com" },
  "token-customer-a": { id: "customer-a", email: "customer-a@example.com" },
  "token-new-owner": { id: "owner-new", email: "owner-new@example.com" },
};

function createTestApp() {
  const repository = createSeededRepository();
  return createApp({
    tokenVerifier: createFakeVerifier(tokens),
    authRepository: repository,
    catalogRepository: repository,
    bookingRepository: repository,
  });
}

describe("authentication and tenant membership", () => {
  it("rejects missing bearer tokens", async () => {
    const response = await request(createTestApp()).get("/api/v1/me");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("resolves the owner role and business from the verified user", async () => {
    const response = await request(createTestApp())
      .get("/api/v1/me")
      .set("Authorization", "Bearer token-owner-a");

    expect(response.status).toBe(200);
    expect(response.body.membership).toMatchObject({
      userId: "owner-a",
      role: "owner",
      businessId: "11111111-1111-1111-1111-111111111111",
    });
  });

  it("does not let owner A read owner B by changing a query parameter", async () => {
    const response = await request(createTestApp())
      .get("/api/v1/owner/business")
      .query({ businessId: "22222222-2222-2222-2222-222222222222" })
      .set("Authorization", "Bearer token-owner-a");

    expect(response.status).toBe(200);
    expect(response.body.business.id).toBe("11111111-1111-1111-1111-111111111111");
    expect(response.body.business.ownerUserId).toBe("owner-a");
  });

  it("forbids a cleaner from using owner business routes", async () => {
    const response = await request(createTestApp())
      .get("/api/v1/owner/business")
      .set("Authorization", "Bearer token-cleaner-a");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("creates one business per owner and ignores a client-supplied owner id", async () => {
    const app = createTestApp();
    const created = await request(app)
      .post("/api/v1/owner/onboarding")
      .set("Authorization", "Bearer token-new-owner")
      .send({
        name: "Nile Clean",
        slug: "nile-clean",
        phone: "+251911000099",
        ownerUserId: "owner-a",
        businessId: "22222222-2222-2222-2222-222222222222",
      });

    expect(created.status).toBe(201);
    expect(created.body.business.ownerUserId).toBe("owner-new");
    expect(created.body.business.slug).toBe("nile-clean");

    const duplicate = await request(app)
      .post("/api/v1/owner/onboarding")
      .set("Authorization", "Bearer token-new-owner")
      .send({
        name: "Second Business",
        slug: "second-business",
        phone: "+251911000098",
      });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("OWNER_ALREADY_HAS_BUSINESS");
  });

  it("rejects a taken slug, an unknown timezone, and anonymous onboarding", async () => {
    const app = createTestApp();
    const business = { name: "Nile Clean", slug: "nile-clean", phone: "+251911000099" };
    const onboard = (body: object) =>
      request(app)
        .post("/api/v1/owner/onboarding")
        .set("Authorization", "Bearer token-new-owner")
        .send(body);

    const taken = await onboard({ ...business, slug: "sparkle-clean" });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe("SLUG_TAKEN");

    const badTimezone = await onboard({ ...business, timezone: "Africa/Atlantis" });
    expect(badTimezone.status).toBe(422);
    expect(badTimezone.body.error.details[0].path).toBe("timezone");

    const anonymous = await request(app)
      .post("/api/v1/owner/onboarding")
      .send(business);
    expect(anonymous.status).toBe(401);
  });

  it("lets a customer open a business but not a cleaner", async () => {
    const app = createTestApp();
    const onboard = (token: string, slug: string) =>
      request(app)
        .post("/api/v1/owner/onboarding")
        .set("Authorization", `Bearer ${token}`)
        .send({ name: "Nile Clean", slug, phone: "+251911000099" });

    const cleaner = await onboard("token-cleaner-a", "cleaner-business");
    expect(cleaner.status).toBe(409);
    expect(cleaner.body.error.code).toBe("ACCOUNT_IS_CLEANER");

    const me = await request(app)
      .get("/api/v1/me")
      .set("Authorization", "Bearer token-cleaner-a");
    expect(me.body.membership.role).toBe("cleaner");

    const customer = await onboard("token-customer-a", "customer-business");
    expect(customer.status).toBe(201);
  });
});
