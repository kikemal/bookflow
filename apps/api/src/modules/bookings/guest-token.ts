import { createHash, randomBytes } from "node:crypto";
import { AppError } from "../../errors.js";

const DEVELOPMENT_PEPPER = "test-guest-token-pepper";
const PLACEHOLDER_PEPPER = "replace-with-a-long-random-string";

export function createGuestToken() {
  return randomBytes(32).toString("base64url");
}

export function hashGuestToken(token: string, pepper: string) {
  return createHash("sha256").update(`${pepper}:${token}`).digest("hex");
}

export function getGuestTokenPepper() {
  const pepper = process.env.GUEST_TOKEN_PEPPER;
  if (
    process.env.NODE_ENV === "production" &&
    (!pepper || pepper === PLACEHOLDER_PEPPER || pepper.length < 32)
  ) {
    throw new AppError(
      503,
      "GUEST_ACCESS_NOT_CONFIGURED",
      "Guest access is not configured on the server.",
    );
  }
  return pepper || DEVELOPMENT_PEPPER;
}
