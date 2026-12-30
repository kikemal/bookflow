import { bookingIdSchema, type CleanerJob } from "@bookflow/shared";
import type { BookingRecord, BookingRepository } from "../../db/booking-repository.js";
import { AppError } from "../../errors.js";
import { parse } from "../../utils/validate.js";
import { assertTransition } from "../bookings/booking-transitions.js";

/** The cleaner's identity, resolved on the server from verified membership. */
export type CleanerScope = { userId: string; businessId: string; cleanerId: string };

function jobNotFound() {
  return new AppError(404, "JOB_NOT_FOUND", "Job not found.");
}

function hasOpenRequest(booking: BookingRecord) {
  return booking.cancellationRequest?.status === "pending";
}

/** Only what the cleaner needs for the visit. Contact details and price are left out. */
function toCleanerJob(booking: BookingRecord): CleanerJob {
  return {
    id: booking.id,
    status: booking.status,
    businessName: booking.businessName,
    timezone: booking.businessTimezone,
    serviceName: booking.serviceNameSnapshot,
    scheduledStartAt: booking.scheduledStartAt ?? booking.requestedStartAt,
    scheduledEndAt: booking.scheduledEndAt,
    durationMinutes: booking.durationMinutesSnapshot,
    customerName: booking.customerNameSnapshot,
    address: booking.addressSnapshot,
    instructions: booking.instructions,
    cancellationRequested: hasOpenRequest(booking),
  };
}

export async function listJobs(bookings: BookingRepository, cleaner: CleanerScope) {
  const records = await bookings.listBookingsForCleaner(cleaner);
  return { jobs: records.map(toCleanerJob) };
}

export async function getJob(
  bookings: BookingRepository,
  cleaner: CleanerScope,
  rawBookingId: unknown,
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  const booking = await bookings.findBookingForCleaner(bookingId, cleaner);
  if (!booking) {
    throw jobNotFound();
  }
  return { job: toCleanerJob(booking) };
}

export async function progressJob(
  bookings: BookingRepository,
  cleaner: CleanerScope,
  rawBookingId: unknown,
  to: "in_progress" | "completed",
) {
  const bookingId = parse(bookingIdSchema, rawBookingId, 400);
  const updated = await bookings.progressBookingForCleaner(
    { ...cleaner, bookingId, to },
    (booking) => {
      assertTransition(booking.status, to);
      // Starting would end the customer's right to cancel before the owner decides.
      if (hasOpenRequest(booking)) {
        throw new AppError(
          409,
          "CANCELLATION_PENDING",
          "The customer asked to cancel. The business owner must decide first.",
        );
      }
    },
  );
  if (!updated) {
    throw jobNotFound();
  }
  return { job: toCleanerJob(updated) };
}
