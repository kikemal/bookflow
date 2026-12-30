import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { PostgresBookingRepository } from "../src/db/postgres-booking-repository.js";
import { getPool } from "../src/db/postgres.js";
import { createFakeVerifier } from "./helpers.js";

/**
 * Runs the real SQL against a throwaway local Postgres. It never uses the DATABASE_URL
 * from .env, so it cannot touch Supabase.
 */
const OWNER = "aaaaaaaa-0000-4000-8000-000000000001";
const CUSTOMER = "aaaaaaaa-0000-4000-8000-000000000002";
const CLEANER_USER = "aaaaaaaa-0000-4000-8000-000000000003";
const RIVAL = "aaaaaaaa-0000-4000-8000-000000000004";

const migrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../supabase/migrations",
);
const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
const at = (time: string) => `${day}T${time}:00+03:00`;
const allWeek = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  isOpen: true,
  start: "08:00",
  end: "17:00",
}));

// Postgres for Windows needs the Visual C++ runtime. CI runs on Linux and never skips.
const missingRuntime =
  process.platform === "win32" &&
  !(process.env.PATH ?? "")
    .split(path.delimiter)
    .some((dir) => dir && existsSync(path.join(dir, "vcruntime140.dll")));
if (missingRuntime) {
  console.warn(
    "Skipping the Postgres tests: install the Microsoft Visual C++ Redistributable (x64) to run them.",
  );
}

let server: EmbeddedPostgres;
let dataDir: string;
let previousUrl: string | undefined;
let app: ReturnType<typeof createApp>;
let serviceId: string;
let businessId: string;
let cleaners: string[];

async function freePort() {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function call(
  method: "get" | "post" | "put" | "patch" | "delete",
  url: string,
  body?: object,
  token = "owner",
) {
  const agent = request(app);
  const pending = agent[method](`/api/v1${url}`);
  if (token) pending.set("Authorization", `Bearer ${token}`);
  return body ? pending.send(body) : pending;
}

async function book(token = "customer") {
  const created = await call(
    "post",
    "/bookings",
    {
      businessSlug: "nile-clean",
      serviceId,
      preferredStartAt: at("10:00"),
      customer: { fullName: "Example Customer", phone: "+251911000099" },
      serviceAddress: "Bole, Addis Ababa",
    },
    token,
  );
  expect(created.status).toBe(201);
  return {
    id: created.body.booking.id as string,
    guestToken: created.body.guestAccessToken as string,
  };
}

function approve(id: string, cleanerId = cleaners[0], time = "10:00") {
  return call("post", `/owner/bookings/${id}/approve`, {
    cleanerId,
    scheduledStartAt: at(time),
  });
}

function tally(responses: { status: number; body: { error?: { code: string } } }[]) {
  return responses
    .map((response) => response.body.error?.code ?? String(response.status))
    .sort();
}

describe.skipIf(missingRuntime)("bookings on Postgres", { timeout: 30_000 }, () => {
  beforeAll(async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "bookflow-pg-"));
    const port = await freePort();
    server = new EmbeddedPostgres({
      databaseDir: path.join(dataDir, "data"),
      port,
      user: "postgres",
      password: "postgres",
      persistent: false,
      initdbFlags: ["--encoding=UTF8", "--locale=C"],
      onLog: () => {},
      onError: () => {},
    });
    await server.initialise();
    await server.start();
    previousUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${port}/postgres`;
    for (const file of (await readdir(migrationsDir)).sort()) {
      await getPool().query(await readFile(path.join(migrationsDir, file), "utf8"));
    }
  }, 120_000);

  afterAll(async () => {
    await getPool().end();
    await server.stop();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    await rm(dataDir, { recursive: true, force: true });
  }, 60_000);

  beforeEach(async () => {
    await getPool().query("TRUNCATE businesses, customers CASCADE");
    app = createApp({
      tokenVerifier: createFakeVerifier({
        owner: { id: OWNER, email: "owner@example.com" },
        rival: { id: RIVAL, email: "rival@example.com" },
        customer: { id: CUSTOMER, email: "customer@example.com" },
        cleaner: {
          id: CLEANER_USER,
          email: "cleaner@example.com",
          emailVerified: true,
        },
      }),
    });
    const business = await call("post", "/owner/onboarding", {
      name: "Nile Clean",
      slug: "nile-clean",
      phone: "+251911000001",
    });
    businessId = business.body.business.id;
    const service = await call("post", "/owner/services", {
      name: "Home cleaning",
      priceMinor: 120000,
      durationMinutes: 120,
    });
    serviceId = service.body.service.id;
    await call("put", "/owner/business-hours", { hours: allWeek });
    cleaners = [];
    for (const fullName of ["Cleaner One", "Cleaner Two"]) {
      const cleaner = await call("post", "/owner/cleaners", {
        fullName,
        phone: "+251911000002",
        email: fullName === "Cleaner One" ? "cleaner@example.com" : undefined,
      });
      const { id } = cleaner.body.cleaner;
      await call("put", `/owner/cleaners/${id}/working-hours`, { hours: allWeek });
      cleaners.push(id);
    }
  });

  it("lets only one of several concurrent overlapping approvals win", async () => {
    const ids = [];
    for (let i = 0; i < 6; i += 1) ids.push((await book()).id);
    const times = ["10:00", "10:30", "11:00", "11:30", "10:00", "11:59"];
    const responses = await Promise.all(
      ids.map((id, index) => approve(id, cleaners[0], times[index])),
    );
    // Every pair of these two-hour jobs overlaps, so one winner is the only valid result.
    expect(tally(responses)).toEqual(["200", ...Array(5).fill("SCHEDULE_CONFLICT")]);
    const confirmed = await getPool().query(
      "SELECT 1 FROM bookings WHERE status = 'confirmed'",
    );
    expect(confirmed.rowCount).toBe(1);
  });

  it("approves a booking once when two cleaners are assigned at the same time", async () => {
    const { id } = await book();
    const responses = await Promise.all(
      cleaners.map((cleaner) => approve(id, cleaner)),
    );
    expect(tally(responses)).toEqual(["200", "INVALID_BOOKING_TRANSITION"]);
    const history = await getPool().query(
      "SELECT 1 FROM booking_status_history WHERE to_status = 'confirmed'",
    );
    expect(history.rowCount).toBe(1);
  });

  it("settles a customer cancelling while the owner approves", async () => {
    const { id } = await book();
    const [approved, cancelled] = await Promise.all([
      approve(id),
      call("post", `/customer/bookings/${id}/cancel`, undefined, "customer"),
    ]);
    expect([approved.status, cancelled.status].sort()).toEqual([200, 409]);
    const { booking } = (await call("get", `/owner/bookings/${id}`)).body;
    expect(booking.status).toBe(approved.status === 200 ? "confirmed" : "cancelled");
  });

  it("falls back to the database constraint if the overlap check is skipped", async () => {
    const [first, second] = [await book(), await book()];
    await approve(first.id);
    const attempt = new PostgresBookingRepository().approveBooking(
      {
        businessId,
        bookingId: second.id,
        cleanerId: cleaners[0],
        changedByUserId: OWNER,
      },
      () => ({
        scheduledStartAt: new Date(at("11:00")).toISOString(),
        scheduledEndAt: new Date(at("13:00")).toISOString(),
      }),
    );
    await expect(attempt).rejects.toMatchObject({ code: "SCHEDULE_CONFLICT" });
    const { booking } = (await call("get", `/owner/bookings/${second.id}`)).body;
    expect(booking).toMatchObject({ status: "pending", cleaner: null });
  });

  it("reads hours and unavailable periods, and allows back-to-back jobs", async () => {
    const [first, second] = [await book(), await book()];
    await call("post", `/owner/cleaners/${cleaners[0]}/unavailability`, {
      startsAt: at("08:00"),
      endsAt: at("10:00"),
    });
    expect(tally([await approve(first.id, cleaners[0], "09:00")])).toEqual([
      "SCHEDULE_CONFLICT",
    ]);
    expect(tally([await approve(first.id, cleaners[0], "15:30")])).toEqual([
      "OUTSIDE_BUSINESS_HOURS",
    ]);
    expect((await approve(first.id)).status).toBe(200);
    expect((await approve(second.id, cleaners[0], "12:00")).status).toBe(200);
  });

  it("runs the cancellation request flow and records who cancelled", async () => {
    const { id } = await book();
    await approve(id);
    const ask = () =>
      call(
        "post",
        `/customer/bookings/${id}/cancellation-requests`,
        { reason: "Travelling" },
        "customer",
      );
    const decide = (decision: string, reason: string) =>
      call("post", `/owner/bookings/${id}/cancellation-decision`, { decision, reason });

    expect(tally(await Promise.all([ask(), ask()]))).toEqual([
      "201",
      "CANCELLATION_ALREADY_REQUESTED",
    ]);
    const kept = await decide("reject", "Too late");
    expect(kept.body.booking).toMatchObject({
      status: "confirmed",
      cancellationRequest: { status: "rejected", decisionReason: "Too late" },
    });

    await ask();
    const done = await decide("approve", "Agreed");
    expect(done.body.booking).toMatchObject({
      status: "cancelled",
      cancellationReason: "Agreed",
      cancellationRequest: { status: "approved", reason: "Travelling" },
    });
    expect(
      done.body.history.map((entry: { toStatus: string }) => entry.toStatus),
    ).toEqual(["pending", "confirmed", "cancelled"]);
    const row = await getPool().query(
      "SELECT cancelled_by_role, cancelled_at FROM bookings WHERE id = $1",
      [id],
    );
    expect(row.rows[0].cancelled_by_role).toBe("customer");
    expect(row.rows[0].cancelled_at).toBeInstanceOf(Date);
  });

  it("runs a job from booking to recorded payment", async () => {
    const guest = await book("");
    await approve(guest.id);
    const other = await book();
    await approve(other.id, cleaners[1]);

    const { jobs } = (await call("get", "/cleaner/jobs", undefined, "cleaner")).body;
    expect(jobs.map((job: { id: string }) => job.id)).toEqual([guest.id]);
    const act = (id: string, action: string) =>
      call("post", `/cleaner/jobs/${id}/${action}`, undefined, "cleaner");
    expect((await act(other.id, "start")).status).toBe(404);

    expect(tally(await Promise.all([1, 2].map(() => act(guest.id, "start"))))).toEqual([
      "200",
      "INVALID_BOOKING_TRANSITION",
    ]);
    expect((await act(guest.id, "complete")).body.job.status).toBe("completed");
    expect((await call("get", "/owner/summary")).body.paid).toEqual([]);

    const pay = (body: object) =>
      call("post", `/owner/bookings/${guest.id}/payment`, body);
    const paid = { status: "paid", amountMinor: 120000, method: "cash" };
    expect(tally([await pay({ ...paid, amountMinor: 1 })])).toEqual([
      "PAYMENT_AMOUNT_MISMATCH",
    ]);
    expect(tally(await Promise.all([pay(paid), pay(paid)]))).toEqual(["200", "200"]);
    expect((await call("get", "/owner/summary")).body.paid).toEqual([
      { currency: "ETB", amountMinor: 120000, count: 1 },
    ]);
    const row = await getPool().query(
      "SELECT recorded_by_user_id, business_id FROM payments",
    );
    expect(row.rows).toEqual([{ recorded_by_user_id: OWNER, business_id: businessId }]);

    const undone = await pay({ status: "unpaid" });
    expect(undone.body.booking.payment).toEqual({
      status: "unpaid",
      amountMinor: 120000,
      currency: "ETB",
      method: null,
      paidAt: null,
    });
    expect((await call("get", "/owner/summary")).body.paid).toEqual([]);
    expect(
      undone.body.history.map(
        (entry: { changedByRole: string }) => entry.changedByRole,
      ),
    ).toEqual(["guest", "owner", "cleaner", "cleaner"]);
  });

  it("filters by business-local dates and counts bookings by status", async () => {
    const setTime = (id: string, iso: string) =>
      getPool().query("UPDATE bookings SET requested_start_at = $2 WHERE id = $1", [
        id,
        iso,
      ]);
    const nextDay = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000)
      .toISOString()
      .slice(0, 10);
    const [early, late, after] = [await book(), await book(), await book()];
    // In UTC the first of these falls on the day before.
    await setTime(early.id, at("00:30"));
    await setTime(late.id, at("23:30"));
    await setTime(after.id, `${nextDay}T00:30:00+03:00`);
    const list = async (query: string) =>
      (await call("get", `/owner/bookings?${query}`)).body.bookings.map(
        (booking: { id: string }) => booking.id,
      );
    expect(await list(`from=${day}&to=${day}`)).toEqual([early.id, late.id]);
    expect(await list(`from=${nextDay}`)).toEqual([after.id]);

    await approve(early.id);
    expect(await list(`from=${day}&to=${day}&status=confirmed`)).toEqual([early.id]);
    await call(
      "post",
      `/customer/bookings/${early.id}/cancellation-requests`,
      undefined,
      "customer",
    );
    await call("post", `/owner/bookings/${late.id}/reject`);
    expect((await call("get", "/owner/summary")).body.bookings).toEqual({
      pending: 1,
      confirmed: 1,
      inProgress: 0,
      completed: 0,
      cancellationRequests: 1,
    });
  });

  it("keeps two businesses apart on every owner route", async () => {
    const rival = (method: Parameters<typeof call>[0], url: string, body?: object) =>
      call(method, url, body, "rival");
    await rival("post", "/owner/onboarding", {
      name: "Rival Clean",
      slug: "rival-clean",
      phone: "+251911000009",
    });
    const { id } = await book();
    await approve(id);
    const pending = await book();
    const booking = `/owner/bookings/${id}`;
    const cleaner = `/owner/cleaners/${cleaners[0]}`;
    const away = { startsAt: at("08:00"), endsAt: at("09:00") };
    const own = await call("post", `${cleaner}/unavailability`, away);
    const awayId = own.body.unavailability.id;

    const attempts: [Parameters<typeof call>[0], string, object?][] = [
      ["get", booking],
      [
        "post",
        `/owner/bookings/${pending.id}/approve`,
        { cleanerId: cleaners[1], scheduledStartAt: at("10:00") },
      ],
      ["post", `/owner/bookings/${pending.id}/reject`],
      ["post", `${booking}/cancel`],
      ["post", `${booking}/cancellation-decision`, { decision: "approve" }],
      [
        "post",
        `${booking}/payment`,
        { status: "paid", amountMinor: 120000, method: "cash" },
      ],
      ["get", cleaner],
      ["patch", cleaner, { fullName: "Taken Over" }],
      ["post", `${cleaner}/deactivate`],
      ["get", `${cleaner}/working-hours`],
      ["put", `${cleaner}/working-hours`, { hours: allWeek }],
      ["get", `${cleaner}/unavailability`],
      ["post", `${cleaner}/unavailability`, away],
      ["delete", `${cleaner}/unavailability/${awayId}`],
      ["patch", `/owner/services/${serviceId}`, { name: "Taken Over" }],
      ["post", `/owner/services/${serviceId}/deactivate`],
    ];
    const snapshot = async () => [
      (await call("get", booking)).body,
      (await call("get", "/owner/bookings")).body,
      (await call("get", "/owner/cleaners")).body,
      (await call("get", "/owner/services")).body,
      (await call("get", `${cleaner}/unavailability`)).body,
      (await call("get", "/owner/summary")).body,
    ];
    const before = await snapshot();
    for (const [method, url, body] of attempts) {
      const response = await rival(method, url, body);
      expect(`${method} ${url} ${response.status}`).toBe(`${method} ${url} 404`);
    }
    expect(await snapshot()).toEqual(before);

    expect((await rival("get", "/owner/bookings")).body.bookings).toEqual([]);
    expect((await rival("get", "/owner/cleaners")).body.cleaners).toEqual([]);
    expect((await rival("get", "/owner/services")).body.services).toEqual([]);
    expect((await rival("get", "/owner/summary")).body).toMatchObject({
      bookings: { pending: 0, confirmed: 0 },
      paid: [],
    });
  });

  it("ends guest access when the token expires or is revoked", async () => {
    const guest = await book("");
    const open = async () =>
      (await call("post", "/guest-bookings/access", { token: guest.guestToken }, ""))
        .status;
    expect(await open()).toBe(200);
    const set = (values: string) =>
      getPool().query(`UPDATE guest_booking_access SET ${values}`);
    await set("expires_at = NOW() - INTERVAL '1 second'");
    expect(await open()).toBe(404);
    await set("expires_at = NOW() + INTERVAL '1 day'");
    expect(await open()).toBe(200);
    await set("revoked_at = NOW()");
    expect(await open()).toBe(404);
  });

  it("extends guest access when a later time is approved, but never shortens it", async () => {
    const expiry = async (id: string) =>
      (
        await getPool().query(
          "SELECT expires_at FROM guest_booking_access WHERE booking_id = $1",
          [id],
        )
      ).rows[0].expires_at.getTime();
    // The requested visit is 10:00 to 12:00.
    const requested = new Date(at("12:00")).getTime() + 30 * 86_400_000;
    const [later, earlier] = [await book(""), await book("")];
    expect(await expiry(later.id)).toBe(requested);

    expect((await approve(later.id, cleaners[0], "14:00")).status).toBe(200);
    expect((await approve(earlier.id, cleaners[1], "08:00")).status).toBe(200);
    expect(await expiry(later.id)).toBe(requested + 4 * 3_600_000);
    expect(await expiry(earlier.id)).toBe(requested);
  });

  it("filters a 25-hour day when clocks go back", async () => {
    const [before, first, last] = [await book(), await book(), await book()];
    await getPool().query("UPDATE businesses SET timezone = 'America/New_York'");
    // 7 November 2027 in New York runs from 04:00 UTC to 05:00 UTC the next day.
    for (const [id, iso] of [
      [before.id, "2027-11-07T03:59:00Z"],
      [first.id, "2027-11-07T04:00:00Z"],
      [last.id, "2027-11-08T04:59:00Z"],
    ]) {
      await getPool().query(
        "UPDATE bookings SET requested_start_at = $2 WHERE id = $1",
        [id, iso],
      );
    }
    const list = await call("get", "/owner/bookings?from=2027-11-07&to=2027-11-07");
    expect(list.body.bookings.map((item: { id: string }) => item.id)).toEqual([
      first.id,
      last.id,
    ]);
  });

  it("keeps every table closed to Supabase's public API", async () => {
    const open = await getPool().query(
      `SELECT relname FROM pg_class
       WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')
         AND NOT relrowsecurity`,
    );
    expect(open.rows).toEqual([]);
    const policies = await getPool().query("SELECT policyname FROM pg_policies");
    expect(policies.rows).toEqual([]);
  });

  it("keeps working after the database drops its connections", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await Promise.all([1, 2, 3].map(() => call("get", "/owner/bookings")));
    await getPool()
      .query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
         WHERE pid <> pg_backend_pid() AND backend_type = 'client backend'`,
      )
      .catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await call("get", "/owner/bookings")).status).toBe(200);
    log.mockRestore();
  });

  it("settles a cleaner starting while the owner cancels", async () => {
    const { id } = await book();
    await approve(id);
    const [started, cancelled] = await Promise.all([
      call("post", `/cleaner/jobs/${id}/start`, undefined, "cleaner"),
      call("post", `/owner/bookings/${id}/cancel`),
    ]);
    expect([started.status, cancelled.status].sort()).toEqual([200, 409]);
  });

  it("records guest and owner cancellations and stores a rejection reason", async () => {
    const guest = await book("");
    await approve(guest.id);
    const asked = await call(
      "post",
      "/guest-bookings/cancellation-requests",
      { token: guest.guestToken },
      "",
    );
    expect(asked.status).toBe(201);
    await call("post", `/owner/bookings/${guest.id}/cancel`);

    const direct = await book();
    await call("post", `/owner/bookings/${direct.id}/cancel`, { reason: "Ill" });
    const roles = await getPool().query(
      "SELECT id, cancelled_by_role AS role FROM bookings",
    );
    const roleOf = (id: string) => roles.rows.find((row) => row.id === id).role;
    expect(roleOf(guest.id)).toBe("guest");
    expect(roleOf(direct.id)).toBe("owner");

    const rejected = await book();
    const response = await call("post", `/owner/bookings/${rejected.id}/reject`, {
      reason: "Fully booked",
    });
    expect(response.body.booking).toMatchObject({
      status: "rejected",
      rejectionReason: "Fully booked",
    });
    const list = await call("get", "/owner/bookings");
    expect(list.body.bookings).toHaveLength(3);
  });
});
