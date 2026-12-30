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
});
