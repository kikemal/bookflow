import type { Request, Response } from "express";
import { AppError } from "../../errors.js";

export function getMe(req: Request, res: Response) {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  res.json({
    user: {
      id: req.auth.user.id,
      email: req.auth.user.email ?? null,
    },
    membership: req.auth.membership,
  });
}
