import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { assertProductionConfig, getTrustProxyHops } from "../src/config.js";
import { getPgConfig } from "../src/db/pg-config.js";
import { errorHandler } from "../src/middleware/error-handler.js";
import { requestId } from "../src/middleware/request-id.js";
import { createFakeVerifier, createSeededRepository } from "./helpers.js";

const valid = {
  NODE_ENV: "production",
  CORS_ORIGIN: "https://bookflow.example.com",
  DATABASE_URL: "postgresql://user@db.example.com/postgres",
  GUEST_TOKEN_PEPPER: "x".repeat(32),
  SUPABASE_ANON_KEY: "public-key",
  SUPABASE_URL: "https://project.supabase.co",
};

function createTestApp() {
  const repository = createSeededRepository();
  return createApp({
    tokenVerifier: createFakeVerifier({}),
    authRepository: repository,
    catalogRepository: repository,
    bookingRepository: repository,
    teamRepository: repository,
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("production configuration", () => {
  it("accepts complete settings and ignores other environments", () => {
    expect(() => assertProductionConfig(valid)).not.toThrow();
    expect(() => assertProductionConfig({ NODE_ENV: "development" })).not.toThrow();
  });

  it.each([
    ["DATABASE_URL", undefined],
    ["SUPABASE_URL", "https://your-project.supabase.co"],
    ["SUPABASE_ANON_KEY", "your-supabase-anon-key"],
    ["GUEST_TOKEN_PEPPER", "replace-with-a-long-random-string"],
    ["GUEST_TOKEN_PEPPER", "secret-but-short"],
    ["CORS_ORIGIN", "https://bookflow.example.com/"],
    ["CORS_ORIGIN", "*"],
  ])("rejects %s set to %s without printing the value", (name, value) => {
    let message = "";
    try {
      assertProductionConfig({ ...valid, [name]: value });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain(name);
    if (value && value !== "*") expect(message).not.toContain(value);
  });

  it("reads the proxy count and rejects invalid values", () => {
    expect(getTrustProxyHops({})).toBe(0);
    expect(getTrustProxyHops({ TRUST_PROXY_HOPS: "2" })).toBe(2);
    for (const value of ["true", "-1", "1.5", "99"]) {
      expect(() => getTrustProxyHops({ TRUST_PROXY_HOPS: value })).toThrow();
    }
  });

  it("verifies the database certificate when a CA is provided", () => {
    const url = "postgresql://user@db.example.com/postgres";
    expect(getPgConfig(url, {}).ssl).toEqual({ rejectUnauthorized: false });
    expect(getPgConfig(url, { DATABASE_CA_CERT: "line 1\\nline 2" }).ssl).toEqual({
      ca: "line 1\nline 2",
      rejectUnauthorized: true,
    });
    expect(getPgConfig("postgresql://user@localhost/db", {}).ssl).toBeUndefined();
  });
});

describe("behind a proxy", () => {
  const attempt = (app: ReturnType<typeof createApp>, ip: string) =>
    request(app)
      .post("/api/v1/guest-bookings/access")
      .set("X-Forwarded-For", ip)
      .send({ token: "x".repeat(43) });

  it("limits each visitor separately once the proxy is trusted", async () => {
    vi.stubEnv("TRUST_PROXY_HOPS", "1");
    const app = createTestApp();
    for (let i = 0; i < 30; i += 1) await attempt(app, "203.0.113.1");
    expect((await attempt(app, "203.0.113.1")).status).toBe(429);
    // Addresses the visitor adds in front of the proxy's own entry are ignored.
    expect((await attempt(app, "198.51.100.9, 203.0.113.1")).status).toBe(429);
    expect((await attempt(app, "203.0.113.2")).status).toBe(404);
  });

  it("ignores the header by default, so it cannot be faked", async () => {
    vi.stubEnv("TRUST_PROXY_HOPS", "");
    const app = createTestApp();
    for (let i = 0; i < 30; i += 1) await attempt(app, `203.0.113.${i}`);
    expect((await attempt(app, "203.0.113.200")).status).toBe(429);
  });
});

describe("responses", () => {
  it("sets security headers and allows only the configured origin", async () => {
    const response = await request(createTestApp())
      .get("/health")
      .set("Origin", "https://evil.example.com");
    expect(response.headers).toMatchObject({
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    });
    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["access-control-allow-origin"]).toBe(
      "http://localhost:3000",
    );
  });

  it("replaces unsafe request ids", async () => {
    const id = async (value: string) =>
      (await request(createTestApp()).get("/health").set("X-Request-Id", value))
        .headers["x-request-id"];
    expect(await id("trace-123")).toBe("trace-123");
    expect(await id('"}{"level":"fake')).toMatch(/^[0-9a-f-]{36}$/);
    expect(await id("x".repeat(500))).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("logs unexpected errors without database details or leaking them", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = express();
    app.use(requestId);
    app.get("/boom", () => {
      throw Object.assign(new Error("query failed"), {
        code: "23505",
        detail: "Key (phone)=(+251911000099) already exists.",
      });
    });
    app.use(errorHandler);
    const response = await request(app).get("/boom?token=secret-value");
    expect(response.status).toBe(500);
    expect(response.text).not.toContain("query failed");

    expect(log).toHaveBeenCalledOnce();
    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({
      level: "error",
      requestId: response.body.error.requestId,
      method: "GET",
      path: "/boom",
      code: "23505",
      message: "query failed",
    });
    expect(line).not.toContain("+251911000099");
    expect(line).not.toContain("secret-value");
  });
});
