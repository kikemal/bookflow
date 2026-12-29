import type { Membership } from "@bookflow/shared";
import type { AuthUser } from "../auth/token-verifier.js";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: {
        user: AuthUser;
        membership: Membership;
      };
    }
  }
}

export {};
