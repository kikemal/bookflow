import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { assertServiceBookable } from "../src/modules/services/service-service.js";
import { createFakeVerifier, createSeededRepository } from "./helpers.js";

const tokens = {
  "token-owner-a": { id: "owner-a", email: "owner-a@example.com" },
  "token-owner-b": { id: "owner-b", email: "owner-b@example.com" },
  "token-cleaner-a": { id: "cleaner-a", email: "cleaner-a@example.com" },
};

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

describe("public catalog and owner services", () => {
  it("lists only active public services for a business", async () => {
    const { app } = createTestApp();
    const response = await request(app).get(
      "/api/v1/businesses/sparkle-clean/services",
    );

    expect(response.status).toBe(200);
    expect(response.body.services).toHaveLength(1);
    expect(response.body.services[0].name).toBe("Home cleaning");
  });

  it("does not let owner A update owner B services", async () => {
    const { app } = createTestApp();
    const response = await request(app)
      .patch("/api/v1/owner/services/77777777-7777-7777-7777-777777777777")
      .set("Authorization", "Bearer token-owner-a")
      .send({ priceMinor: 1 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("SERVICE_NOT_FOUND");
  });

  it("creates a service with the owner business currency and ignores client tenant ids", async () => {
    const { app } = createTestApp();
    const response = await request(app)
      .post("/api/v1/owner/services")
      .set("Authorization", "Bearer token-owner-a")
      .send({
        name: "Move-out clean",
        priceMinor: 180000,
        durationMinutes: 150,
        currency: "USD",
        businessId: "22222222-2222-2222-2222-222222222222",
      });

    expect(response.status).toBe(201);
    expect(response.body.service.currency).toBe("ETB");
    expect(response.body.service.businessId).toBe(
      "11111111-1111-1111-1111-111111111111",
    );
  });

  it("rejects inactive services for new bookings", async () => {
    const { repository } = createTestApp();

    await expect(
      assertServiceBookable(
        repository,
        "11111111-1111-1111-1111-111111111111",
        "66666666-6666-6666-6666-666666666666",
      ),
    ).rejects.toMatchObject({ code: "SERVICE_NOT_BOOKABLE" });
  });

  it("lets an owner deactivate only their own service", async () => {
    const { app } = createTestApp();
    const deactivated = await request(app)
      .post("/api/v1/owner/services/55555555-5555-5555-5555-555555555555/deactivate")
      .set("Authorization", "Bearer token-owner-a");

    expect(deactivated.status).toBe(200);
    expect(deactivated.body.service.isActive).toBe(false);

    const publicList = await request(app).get(
      "/api/v1/businesses/sparkle-clean/services",
    );
    expect(publicList.body.services).toHaveLength(0);
  });
});
