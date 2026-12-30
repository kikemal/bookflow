import request from "supertest";
import { createApp } from "../src/app.js";
import { createFakeVerifier, createSeededRepository } from "./helpers.js";

export const BUSINESS_A = "11111111-1111-1111-1111-111111111111";
export const BUSINESS_B = "22222222-2222-2222-2222-222222222222";
export const CLEANER_A = "33333333-3333-3333-3333-333333333333";
export const CLEANER_A2 = "33333333-3333-3333-3333-333333333334";
export const CLEANER_B = "33333333-3333-3333-3333-333333333335";

const tokens = Object.fromEntries(
  ["owner-a", "owner-b", "cleaner-a", "cleaner-b", "customer-a", "customer-b"].map(
    (id) => [id, { id, email: `${id}@example.com`, emailVerified: true }],
  ),
);

export const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
export const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
/** A time in Addis Ababa, five days ahead. */
export const at = (time: string) => `${day}T${time}:00+03:00`;

export function week(start = "08:00", end = "17:00", closedDay?: number) {
  return Array.from({ length: 7 }, (_, index) =>
    index === closedDay
      ? { weekday: index, isOpen: false, start: null, end: null }
      : { weekday: index, isOpen: true, start, end },
  );
}

export function setup() {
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
