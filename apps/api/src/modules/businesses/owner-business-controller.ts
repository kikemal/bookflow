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
      const ownerUserId = requireOwnerUserId(req);
      // The owner role takes priority, so this account would lose its cleaner access.
      if (req.auth?.membership.role === "cleaner") {
        throw new AppError(
          409,
          "ACCOUNT_IS_CLEANER",
          "This account belongs to a cleaner. Use a different account to run a business.",
        );
      }
      const business = await onboardOwnerBusiness(repository, ownerUserId, req.body);
      res.status(201).json({ business });
    },
  };
}
