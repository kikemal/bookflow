import { ownerBookingsQuerySchema } from "@bookflow/shared";
import type { Request, Response } from "express";
import type { BookingRepository } from "../../db/booking-repository.js";
import { AppError } from "../../errors.js";
import { requireBusinessId } from "../../middleware/authorize.js";
import { parse } from "../../utils/validate.js";
import { getOwnerSummary, recordPayment } from "../payments/payment-service.js";
import {
  approveBooking,
  closeBooking,
  decideCancellation,
  getOwnerBooking,
  toOwnerBooking,
  type OwnerScope,
} from "./owner-booking-service.js";

function ownerScope(req: Request): OwnerScope {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  return { userId: req.auth.user.id, businessId: requireBusinessId(req) };
}

function send(res: Response, body: unknown) {
  res.setHeader("Cache-Control", "no-store");
  res.json(body);
}

export function createOwnerBookingController(bookings: BookingRepository) {
  return {
    async list(req: Request, res: Response) {
      const { status } = parse(ownerBookingsQuerySchema, req.query);
      const records = await bookings.listBookingsForBusiness(
        requireBusinessId(req),
        status,
      );
      send(res, { bookings: records.map(toOwnerBooking) });
    },

    async get(req: Request, res: Response) {
      const { bookingId } = req.params;
      send(res, await getOwnerBooking(bookings, ownerScope(req), bookingId));
    },

    async approve(req: Request, res: Response) {
      const { bookingId } = req.params;
      send(res, await approveBooking(bookings, ownerScope(req), bookingId, req.body));
    },

    async reject(req: Request, res: Response) {
      const { bookingId } = req.params;
      send(
        res,
        await closeBooking(bookings, ownerScope(req), bookingId, "rejected", req.body),
      );
    },

    async cancel(req: Request, res: Response) {
      const { bookingId } = req.params;
      send(
        res,
        await closeBooking(bookings, ownerScope(req), bookingId, "cancelled", req.body),
      );
    },

    async payment(req: Request, res: Response) {
      const { bookingId } = req.params;
      send(res, await recordPayment(bookings, ownerScope(req), bookingId, req.body));
    },

    async summary(req: Request, res: Response) {
      send(res, await getOwnerSummary(bookings, ownerScope(req)));
    },

    async decideCancellation(req: Request, res: Response) {
      const { bookingId } = req.params;
      send(
        res,
        await decideCancellation(bookings, ownerScope(req), bookingId, req.body),
      );
    },
  };
}
