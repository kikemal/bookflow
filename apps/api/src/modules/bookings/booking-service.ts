import {
  bookingCreateSchema,
  bookingIdSchema,
  bookingReasonSchema,
  guestAccessSchema,
  guestCancellationRequestSchema,
  type CustomerBooking,
} from "@bookflow/shared";
import type { BookingRecord, BookingRepository } from "../../db/booking-repository.js";
import type { CatalogRepository } from "../../db/catalog-repository.js";
import { AppError } from "../../errors.js";
import { parse } from "../../utils/validate.js";
import {
  createGuestToken,
  getGuestTokenPepper,
  guestAccessExpiry,
  hashGuestToken,
} from "./guest-token.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MIN_LEAD_MS = 2 * HOUR_MS;
const MAX_LEAD_MS = 60 * DAY_MS;

function canCustomerCancel(booking: BookingRecord) {
  return booking.status === "pending";
}

function hasOpenRequest(booking: BookingRecord) {
  return booking.cancellationRequest?.status === "pending";
}

function canRequestCancellation(booking: BookingRecord) {
  return booking.status === "confirmed" && !hasOpenRequest(booking);
}

export function toPublicBooking(booking: BookingRecord): CustomerBooking {
  const requestedEndAt = new Date(
    new Date(booking.requestedStartAt).getTime() +
      booking.durationMinutesSnapshot * 60 * 1000,
  ).toISOString();

  return {
    id: booking.id,
    status: booking.status,
    canCancel: canCustomerCancel(booking),
    canRequestCancellation: canRequestCancellation(booking),
    scheduledStartAt: booking.scheduledStartAt,
    scheduledEndAt: booking.scheduledEndAt,
    rejectionReason: booking.rejectionReason,
    cancellationReason: booking.cancellationReason,
    cancellationRequest: booking.cancellationRequest,
    businessName: booking.businessName,
    timezone: booking.businessTimezone,
    serviceName: booking.serviceNameSnapshot,
    preferredStartAt: booking.requestedStartAt,
    preferredEndAt: requestedEndAt,
    priceMinor: booking.priceMinorSnapshot,
    currency: booking.currencySnapshot,
    durationMinutes: booking.durationMinutesSnapshot,
    address: booking.addressSnapshot,
    instructions: booking.instructions,
    customerName: booking.customerNameSnapshot,
    createdAt: booking.createdAt,
  };
}

export function notFound() {
  return new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
}

function notCancellable() {
  return new AppError(
    409,
    "BOOKING_NOT_CANCELLABLE",
    "Only a pending booking can be cancelled.",
  );
}

function assertBookingWindow(start: Date) {
  const delta = start.getTime() - Date.now();
  if (delta < MIN_LEAD_MS || delta > MAX_LEAD_MS) {
    throw new AppError(
      422,
      "BOOKING_WINDOW_INVALID",
      "Choose a start time between 2 hours and 60 days from now.",
    );
  }
}

export async function createBooking(
  catalog: CatalogRepository,
  bookings: BookingRepository,
  authUserId: string | null,
  rawBody: unknown,
) {
  const input = parse(bookingCreateSchema, rawBody);
  const start = new Date(input.preferredStartAt);
  assertBookingWindow(start);

  const business = await catalog.findActiveBusinessBySlug(input.businessSlug);
  if (!business) {
    throw new AppError(404, "BUSINESS_NOT_FOUND", "Business not found.");
  }

  const service = await catalog.findServiceById(input.serviceId);
  if (!service || service.businessId !== business.id || !service.isActive) {
    throw new AppError(404, "SERVICE_NOT_BOOKABLE", "That service cannot be booked.");
  }

  const guestAccessToken = authUserId ? null : createGuestToken();
  const booking = await bookings.createBooking({
    businessId: business.id,
    serviceId: service.id,
    authUserId,
    requestedStartAt: start.toISOString(),
    serviceNameSnapshot: service.name,
    priceMinorSnapshot: service.priceMinor,
    currencySnapshot: service.currency,
    durationMinutesSnapshot: service.durationMinutes,
    addressSnapshot: input.serviceAddress,
    instructions: input.instructions || null,
    customerNameSnapshot: input.customer.fullName,
    customerPhoneSnapshot: input.customer.phone,
    customerEmailSnapshot: input.customer.email ?? null,
    changedByRole: authUserId ? "customer" : "guest",
    guestAccess: guestAccessToken
      ? {
          tokenHash: hashGuestToken(guestAccessToken, getGuestTokenPepper()),
          expiresAt: guestAccessExpiry(
            new Date(start.getTime() + service.durationMinutes * 60 * 1000),
          ),
        }
      : null,
  });

  return guestAccessToken
    ? { booking: toPublicBooking(booking), guestAccessToken }
    : { booking: toPublicBooking(booking) };
}

async function bookingFromGuestToken(bookings: BookingRepository, rawBody: unknown) {
  const { token } = parse(guestAccessSchema, rawBody);
  const access = await bookings.findGuestAccessByHash(
    hashGuestToken(token, getGuestTokenPepper()),
  );
  if (
    !access ||
    access.revokedAt ||
    new Date(access.expiresAt).getTime() <= Date.now()
  ) {
    throw notFound();
  }

  const booking = await bookings.findBookingById(access.bookingId);
  if (!booking) {
    throw notFound();
  }
  return booking;
}

export async function accessGuestBooking(
  bookings: BookingRepository,
  rawBody: unknown,
) {
  const booking = await bookingFromGuestToken(bookings, rawBody);
  return { booking: toPublicBooking(booking) };
}

// Looked up directly so an owner or cleaner who also books can reach their own bookings.
async function customerIdFor(bookings: BookingRepository, userId: string) {
  return (await bookings.findCustomerByAuthUserId(userId))?.id ?? null;
}

async function ownedBooking(
  bookings: BookingRepository,
  userId: string,
  rawBookingId: string,
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  const customerId = await customerIdFor(bookings, userId);
  const booking = customerId
    ? await bookings.findBookingForCustomer(bookingId, customerId)
    : null;
  if (!booking) {
    throw notFound();
  }
  return booking;
}

async function cancel(
  bookings: BookingRepository,
  booking: BookingRecord,
  changedByUserId: string | null,
  changedByRole: string,
) {
  if (!canCustomerCancel(booking)) {
    throw notCancellable();
  }
  const cancelled = await bookings.cancelPendingBooking({
    bookingId: booking.id,
    customerId: booking.customerId,
    changedByUserId,
    changedByRole,
  });
  if (!cancelled) {
    throw notCancellable();
  }
  return { booking: toPublicBooking(cancelled) };
}

export async function listCustomerBookings(
  bookings: BookingRepository,
  userId: string,
) {
  const customerId = await customerIdFor(bookings, userId);
  if (!customerId) {
    return { bookings: [] };
  }
  const records = await bookings.listBookingsByCustomerId(customerId);
  return { bookings: records.map(toPublicBooking) };
}

export async function getCustomerBooking(
  bookings: BookingRepository,
  userId: string,
  bookingId: string,
) {
  return { booking: toPublicBooking(await ownedBooking(bookings, userId, bookingId)) };
}

async function requestCancellation(
  bookings: BookingRepository,
  booking: BookingRecord,
  reason: string | undefined,
) {
  const updated = await bookings.createCancellationRequest(
    { bookingId: booking.id, customerId: booking.customerId, reason: reason || null },
    (current) => {
      if (hasOpenRequest(current)) {
        throw new AppError(
          409,
          "CANCELLATION_ALREADY_REQUESTED",
          "Cancellation was already requested. The business has not decided yet.",
        );
      }
      if (!canRequestCancellation(current)) {
        throw new AppError(
          409,
          "CANCELLATION_REQUEST_NOT_ALLOWED",
          "Only a confirmed booking can have a cancellation request.",
        );
      }
    },
  );
  if (!updated) {
    throw notFound();
  }
  return { booking: toPublicBooking(updated) };
}

export async function requestCustomerCancellation(
  bookings: BookingRepository,
  userId: string,
  bookingId: string,
  rawBody: unknown,
) {
  const { reason } = parse(bookingReasonSchema, rawBody);
  const booking = await ownedBooking(bookings, userId, bookingId);
  return requestCancellation(bookings, booking, reason);
}

export async function requestGuestCancellation(
  bookings: BookingRepository,
  rawBody: unknown,
) {
  const { reason } = parse(guestCancellationRequestSchema, rawBody);
  const booking = await bookingFromGuestToken(bookings, rawBody);
  return requestCancellation(bookings, booking, reason);
}

export async function cancelCustomerBooking(
  bookings: BookingRepository,
  userId: string,
  bookingId: string,
) {
  const booking = await ownedBooking(bookings, userId, bookingId);
  return cancel(bookings, booking, userId, "customer");
}

export async function cancelGuestBooking(
  bookings: BookingRepository,
  rawBody: unknown,
) {
  const booking = await bookingFromGuestToken(bookings, rawBody);
  return cancel(bookings, booking, null, "guest");
}
