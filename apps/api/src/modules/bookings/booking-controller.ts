import type { Request, Response } from "express";
import type { BookingRepository } from "../../db/booking-repository.js";
import type { CatalogRepository } from "../../db/catalog-repository.js";
import { AppError } from "../../errors.js";
import {
  accessGuestBooking,
  cancelCustomerBooking,
  cancelGuestBooking,
  createBooking,
  getCustomerBooking,
  listCustomerBookings,
  requestCustomerCancellation,
  requestGuestCancellation,
} from "./booking-service.js";

function requireUserId(req: Request) {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  return req.auth.user.id;
}

function send(res: Response, body: unknown, status = 200) {
  res.setHeader("Cache-Control", "no-store");
  res.status(status).json(body);
}

export function createBookingController(
  catalog: CatalogRepository,
  bookings: BookingRepository,
) {
  return {
    async create(req: Request, res: Response) {
      const userId = req.auth?.user.id ?? null;
      send(res, await createBooking(catalog, bookings, userId, req.body), 201);
    },
    async accessGuest(req: Request, res: Response) {
      send(res, await accessGuestBooking(bookings, req.body));
    },
    async cancelGuest(req: Request, res: Response) {
      send(res, await cancelGuestBooking(bookings, req.body));
    },
    async requestGuestCancellation(req: Request, res: Response) {
      send(res, await requestGuestCancellation(bookings, req.body), 201);
    },
    async requestMyCancellation(req: Request, res: Response) {
      send(
        res,
        await requestCustomerCancellation(
          bookings,
          requireUserId(req),
          String(req.params.bookingId),
          req.body,
        ),
        201,
      );
    },
    async listMine(req: Request, res: Response) {
      send(res, await listCustomerBookings(bookings, requireUserId(req)));
    },
    async getMine(req: Request, res: Response) {
      send(
        res,
        await getCustomerBooking(
          bookings,
          requireUserId(req),
          String(req.params.bookingId),
        ),
      );
    },
    async cancelMine(req: Request, res: Response) {
      send(
        res,
        await cancelCustomerBooking(
          bookings,
          requireUserId(req),
          String(req.params.bookingId),
        ),
      );
    },
  };
}
