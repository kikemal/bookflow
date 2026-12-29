import type { Request, Response } from "express";
import type { AuthRepository } from "../../db/auth-repository.js";
import { AppError } from "../../errors.js";
import { getOwnerBusiness, onboardOwnerBusiness } from "./owner-business-service.js";

function requireOwnerUserId(req: Request) {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  return req.auth.user.id;
}

export function createOwnerBusinessController(repository: AuthRepository) {
  return {
    async getBusiness(req: Request, res: Response) {
      const business = await getOwnerBusiness(repository, requireOwnerUserId(req));
      res.json({ business });
    },

    async onboard(req: Request, res: Response) {
      const business = await onboardOwnerBusiness(
        repository,
        requireOwnerUserId(req),
        req.body,
      );
      res.status(201).json({ business });
    },
  };
}
