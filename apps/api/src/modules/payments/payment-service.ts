import {
  bookingIdSchema,
  paymentRecordSchema,
  type BookingStatus,
  type OwnerSummary,
} from "@bookflow/shared";
import type { BookingRecord, BookingRepository } from "../../db/booking-repository.js";
import { AppError } from "../../errors.js";
import { parse } from "../../utils/validate.js";
import { ownerDetail, type OwnerScope } from "../bookings/owner-booking-service.js";

const CLOCK_SKEW_MS = 5 * 60_000;
const payableStatuses: readonly BookingStatus[] = [
  "confirmed",
  "in_progress",
  "completed",
];

function assertPayable(booking: BookingRecord, amountMinor: number) {
  if (!payableStatuses.includes(booking.status)) {
    throw new AppError(
      409,
      "PAYMENT_NOT_ALLOWED",
      "Only a confirmed, in-progress, or completed booking can be marked as paid.",
    );
  }
  if (amountMinor !== booking.priceMinorSnapshot) {
    throw new AppError(
      422,
      "PAYMENT_AMOUNT_MISMATCH",
      "The amount must equal the booking price. Partial payments are not supported.",
    );
  }
}

/** Payment can be undone in any status, for example after a refund. */
function assertRecorded(booking: BookingRecord) {
  if (!booking.payment) {
    throw new AppError(
      409,
      "NO_PAYMENT_RECORDED",
      "This booking has no recorded payment.",
    );
  }
}

export async function recordPayment(
  bookings: BookingRepository,
  owner: OwnerScope,
  rawBookingId: unknown,
  body: unknown,
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  const input = parse(paymentRecordSchema, body);
  const target = {
    bookingId,
    businessId: owner.businessId,
    recordedByUserId: owner.userId,
  };

  if (input.status === "unpaid") {
    const updated = await bookings.recordPayment(
      { ...target, status: "unpaid", method: null, paidAt: null },
      assertRecorded,
    );
    return ownerDetail(bookings, owner, updated);
  }

  const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
  if (paidAt.getTime() > Date.now() + CLOCK_SKEW_MS) {
    throw new AppError(
      422,
      "PAYMENT_DATE_IN_FUTURE",
      "The payment date cannot be in the future.",
    );
  }
  const updated = await bookings.recordPayment(
    { ...target, status: "paid", method: input.method, paidAt: paidAt.toISOString() },
    (booking) => assertPayable(booking, input.amountMinor),
  );
  return ownerDetail(bookings, owner, updated);
}

/** Payment totals come from recorded paid payments, never from booking prices. */
export async function getOwnerSummary(
  bookings: BookingRepository,
  owner: OwnerScope,
): Promise<OwnerSummary> {
  const [counts, paid] = await Promise.all([
    bookings.countBookings(owner.businessId),
    bookings.sumPaidPayments(owner.businessId),
  ]);
  return { bookings: counts, paid };
}
