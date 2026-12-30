import {
  bookingApproveSchema,
  bookingIdSchema,
  bookingReasonSchema,
  cancellationDecisionSchema,
} from "@bookflow/shared";
import type { BookingRecord, BookingRepository } from "../../db/booking-repository.js";
import { AppError } from "../../errors.js";
import { parse } from "../../utils/validate.js";
import { notFound, toPublicBooking } from "./booking-service.js";
import { assertTransition } from "./booking-transitions.js";
import { guestAccessExpiry } from "./guest-token.js";
import { planApproval } from "./schedule.js";

/** The owner's identity and business, both resolved on the server. */
export type OwnerScope = { userId: string; businessId: string };

export function toOwnerBooking(booking: BookingRecord) {
  return {
    ...toPublicBooking(booking),
    // These describe the customer's rights, so they are left out of the JSON.
    canCancel: undefined,
    canRequestCancellation: undefined,
    customerPhone: booking.customerPhoneSnapshot,
    customerEmail: booking.customerEmailSnapshot,
    cleaner: booking.assignedCleaner,
    payment: booking.payment,
  };
}

export async function ownerDetail(
  bookings: BookingRepository,
  owner: OwnerScope,
  booking: BookingRecord | null,
) {
  if (!booking) {
    throw notFound();
  }
  return {
    booking: toOwnerBooking(booking),
    history: await bookings.listStatusHistory(booking.id, owner.businessId),
  };
}

export async function getOwnerBooking(
  bookings: BookingRepository,
  owner: OwnerScope,
  rawBookingId: unknown,
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  return ownerDetail(
    bookings,
    owner,
    await bookings.findBookingForBusiness(bookingId, owner.businessId),
  );
}

export async function approveBooking(
  bookings: BookingRepository,
  owner: OwnerScope,
  rawBookingId: unknown,
  body: unknown,
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  const { cleanerId, scheduledStartAt } = parse(bookingApproveSchema, body);
  const approved = await bookings.approveBooking(
    {
      bookingId,
      cleanerId,
      businessId: owner.businessId,
      changedByUserId: owner.userId,
    },
    (context) => {
      const schedule = planApproval(context, scheduledStartAt);
      return {
        ...schedule,
        guestAccessExpiresAt: guestAccessExpiry(new Date(schedule.scheduledEndAt)),
      };
    },
  );
  return ownerDetail(bookings, owner, approved);
}

export async function closeBooking(
  bookings: BookingRepository,
  owner: OwnerScope,
  rawBookingId: unknown,
  to: "rejected" | "cancelled",
  body: unknown,
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  const { reason } = parse(bookingReasonSchema, body);
  const closed = await bookings.closeBookingForBusiness(
    {
      bookingId,
      to,
      reason: reason || null,
      businessId: owner.businessId,
      changedByUserId: owner.userId,
    },
    (booking) => assertTransition(booking.status, to),
  );
  return ownerDetail(bookings, owner, closed);
}

function assertOpenRequest(booking: BookingRecord) {
  if (
    booking.status !== "confirmed" ||
    booking.cancellationRequest?.status !== "pending"
  ) {
    throw new AppError(
      409,
      "NO_OPEN_CANCELLATION_REQUEST",
      "This booking has no cancellation request waiting for a decision.",
    );
  }
}

export async function decideCancellation(
  bookings: BookingRepository,
  owner: OwnerScope,
  rawBookingId: unknown,
  body: unknown,
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  const input = parse(cancellationDecisionSchema, body);
  const { businessId, userId } = owner;
  const reason = input.reason || null;
  const decided =
    input.decision === "approve"
      ? await bookings.closeBookingForBusiness(
          { bookingId, businessId, to: "cancelled", reason, changedByUserId: userId },
          assertOpenRequest,
        )
      : await bookings.rejectCancellationRequest(
          { bookingId, businessId, reason, decidedByUserId: userId },
          assertOpenRequest,
        );
  return ownerDetail(bookings, owner, decided);
}
