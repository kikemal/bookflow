import { Router, type Request, type Response } from "express";
import type { BookingRepository } from "../../db/booking-repository.js";
import { AppError } from "../../errors.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { getJob, listJobs, progressJob, type CleanerScope } from "./job-service.js";

function cleanerScope(req: Request): CleanerScope {
  const { businessId, cleanerId } = req.auth?.membership ?? {};
  if (!req.auth || !businessId || !cleanerId) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this resource.");
  }
  return { userId: req.auth.user.id, businessId, cleanerId };
}

function send(res: Response, body: unknown) {
  res.setHeader("Cache-Control", "no-store");
  res.json(body);
}

/** Mount behind authentication and the cleaner role. */
export function createCleanerJobRouter(bookings: BookingRepository) {
  const router = Router();

  router.get(
    "/jobs",
    asyncHandler(async (req, res) => {
      send(res, await listJobs(bookings, cleanerScope(req)));
    }),
  );
  router.get(
    "/jobs/:bookingId",
    asyncHandler(async (req, res) => {
      send(res, await getJob(bookings, cleanerScope(req), req.params.bookingId));
    }),
  );
  for (const [path, to] of [
    ["start", "in_progress"],
    ["complete", "completed"],
  ] as const) {
    router.post(
      `/jobs/:bookingId/${path}`,
      asyncHandler(async (req, res) => {
        const { bookingId } = req.params;
        send(res, await progressJob(bookings, cleanerScope(req), bookingId, to));
      }),
    );
  }

  return router;
}
