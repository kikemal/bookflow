import { ownerOnboardingSchema } from "@bookflow/shared";
import type { AuthRepository } from "../../db/auth-repository.js";
import { AppError } from "../../errors.js";

export async function getOwnerBusiness(
  repository: AuthRepository,
  ownerUserId: string,
) {
  const business = await repository.findBusinessByOwnerUserId(ownerUserId);
  if (!business) {
    throw new AppError(
      404,
      "BUSINESS_NOT_FOUND",
      "No business is linked to this owner.",
    );
  }
  return business;
}

export async function onboardOwnerBusiness(
  repository: AuthRepository,
  ownerUserId: string,
  body: unknown,
) {
  const parsed = ownerOnboardingSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      422,
      "VALIDATION_ERROR",
      "Please check the submitted information.",
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  return repository.createOwnerBusiness(ownerUserId, parsed.data);
}
