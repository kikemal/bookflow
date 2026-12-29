import type { NextFunction, Request, Response } from "express";
import type { TokenVerifier } from "../auth/token-verifier.js";
import type { AuthRepository } from "../db/auth-repository.js";
import { AppError } from "../errors.js";
import { resolveMembership } from "../modules/auth/membership-service.js";
import { asyncHandler } from "../utils/async-handler.js";

export function authenticate(tokenVerifier: TokenVerifier, repository: AuthRepository) {
  return asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.header("authorization");
    const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";

    if (!token) {
      throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }

    const user = await tokenVerifier.verifyAccessToken(token);
    const membership = await resolveMembership(repository, user.id);
    req.auth = { user, membership };
    next();
  });
}
