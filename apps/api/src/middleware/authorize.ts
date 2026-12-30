import type { NextFunction, Request, Response } from "express";
import type { AppRole } from "@bookflow/shared";
import { AppError } from "../errors.js";

/** The caller's business, resolved on the server from verified membership. */
export function requireBusinessId(req: Request) {
  const businessId = req.auth?.membership.businessId;
  if (!businessId) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this resource.");
  }
  return businessId;
}

export function authorize(...roles: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
      return;
    }

    if (!roles.includes(req.auth.membership.role)) {
      next(new AppError(403, "FORBIDDEN", "You do not have access to this resource."));
      return;
    }

    next();
  };
}
