import type { NextFunction, Request, Response } from "express";
import type { AppRole } from "@bookflow/shared";
import { AppError } from "../errors.js";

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
