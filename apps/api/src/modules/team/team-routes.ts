import { Router, type Request, type Response } from "express";
import type { TeamRepository } from "../../db/team-repository.js";
import { requireBusinessId } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  addUnavailability,
  createCleaner,
  deactivateCleaner,
  getBusinessHours,
  getCleaner,
  getCleanerHours,
  listCleaners,
  listUnavailability,
  removeUnavailability,
  setBusinessHours,
  setCleanerHours,
  updateCleaner,
} from "./team-service.js";

/** Mount behind authentication and the owner role check. */
export function createTeamRouter(team: TeamRepository) {
  const router = Router();
  const cleanerId = (req: Request) => String(req.params.cleanerId);

  const handle = (
    work: (businessId: string, req: Request) => Promise<unknown>,
    status = 200,
  ) =>
    asyncHandler(async (req: Request, res: Response) => {
      res.status(status).json(await work(requireBusinessId(req), req));
    });

  router.get(
    "/business-hours",
    handle((businessId) => getBusinessHours(team, businessId)),
  );
  router.put(
    "/business-hours",
    handle((businessId, req) => setBusinessHours(team, businessId, req.body)),
  );

  router.get(
    "/cleaners",
    handle((businessId) => listCleaners(team, businessId)),
  );
  router.post(
    "/cleaners",
    handle((businessId, req) => createCleaner(team, businessId, req.body), 201),
  );
  router.get(
    "/cleaners/:cleanerId",
    handle((businessId, req) => getCleaner(team, businessId, cleanerId(req))),
  );
  router.patch(
    "/cleaners/:cleanerId",
    handle((businessId, req) =>
      updateCleaner(team, businessId, cleanerId(req), req.body),
    ),
  );
  router.post(
    "/cleaners/:cleanerId/deactivate",
    handle((businessId, req) => deactivateCleaner(team, businessId, cleanerId(req))),
  );

  router.get(
    "/cleaners/:cleanerId/working-hours",
    handle((businessId, req) => getCleanerHours(team, businessId, cleanerId(req))),
  );
  router.put(
    "/cleaners/:cleanerId/working-hours",
    handle((businessId, req) =>
      setCleanerHours(team, businessId, cleanerId(req), req.body),
    ),
  );

  router.get(
    "/cleaners/:cleanerId/unavailability",
    handle((businessId, req) => listUnavailability(team, businessId, cleanerId(req))),
  );
  router.post(
    "/cleaners/:cleanerId/unavailability",
    handle(
      (businessId, req) =>
        addUnavailability(team, businessId, cleanerId(req), req.body),
      201,
    ),
  );
  router.delete(
    "/cleaners/:cleanerId/unavailability/:unavailabilityId",
    asyncHandler(async (req: Request, res: Response) => {
      await removeUnavailability(
        team,
        requireBusinessId(req),
        cleanerId(req),
        String(req.params.unavailabilityId),
      );
      res.status(204).end();
    }),
  );

  return router;
}
