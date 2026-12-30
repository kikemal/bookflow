import { bookingIdSchema, ownerBookingsQuerySchema } from "@bookflow/shared";
import type { Request, Response } from "express";
import type { BookingRecord, BookingRepository } from "../../db/booking-repository.js";
import { AppError } from "../../errors.js";
import { requireBusinessId } from "../../middleware/authorize.js";
import { parse } from "../../utils/validate.js";
import { toPublicBooking } from "./booking-service.js";

function toOwnerBooking(booking: BookingRecord) {
  return {
    ...toPublicBooking(booking),
    // canCancel describes the customer's rights, so it is left out of the JSON.
    canCancel: undefined,
    customerPhone: booking.customerPhoneSnapshot,
    customerEmail: booking.customerEmailSnapshot,
  };
}

export function createOwnerBookingController(bookings: BookingRepository) {
  return {
    async list(req: Request, res: Response) {
      const { status } = parse(ownerBookingsQuerySchema, req.query);
      const records = await bookings.listBookingsForBusiness(
        requireBusinessId(req),
        status,
      );
      res.setHeader("Cache-Control", "no-store");
      res.json({ bookings: records.map(toOwnerBooking) });
    },

    async get(req: Request, res: Response) {
      const bookingId = parse(bookingIdSchema, req.params.bookingId, 400);
      const booking = await bookings.findBookingForBusiness(
        bookingId,
        requireBusinessId(req),
      );
      if (!booking) {
        throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
      }
      res.setHeader("Cache-Control", "no-store");
      res.json({ booking: toOwnerBooking(booking) });
    },
  };
}
