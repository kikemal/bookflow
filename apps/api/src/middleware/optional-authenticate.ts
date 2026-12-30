import type { NextFunction, Request, Response } from "express";
import type { TokenVerifier } from "../auth/token-verifier.js";
import type { AuthRepository } from "../db/auth-repository.js";
import { authenticate } from "./authenticate.js";

/** Guests send no Authorization header. A present but invalid header is rejected. */
export function optionalAuthenticate(
  tokenVerifier: TokenVerifier,
  repository: AuthRepository,
) {
  const requireAuth = authenticate(tokenVerifier, repository);
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.header("authorization") === undefined) {
      next();
      return;
    }
    requireAuth(req, res, next);
  };
}
