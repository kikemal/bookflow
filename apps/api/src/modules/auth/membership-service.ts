import type { Membership } from "@bookflow/shared";
import type { AuthUser } from "../../auth/token-verifier.js";
import type { AuthRepository } from "../../db/auth-repository.js";

export async function resolveMembership(
  repository: AuthRepository,
  user: AuthUser,
): Promise<Membership> {
  const userId = user.id;
  const business = await repository.findBusinessByOwnerUserId(userId);
  if (business) {
    return {
      userId,
      role: "owner",
      businessId: business.id,
      cleanerId: null,
      customerId: null,
    };
  }

  const cleaner =
    (await repository.findCleanerByUserId(userId)) ??
    (user.email && user.emailVerified
      ? await repository.linkCleanerByEmail(userId, user.email)
      : null);
  if (cleaner) {
    return {
      userId,
      role: "cleaner",
      businessId: cleaner.businessId,
      cleanerId: cleaner.id,
      customerId: null,
    };
  }

  const customer = await repository.findCustomerByAuthUserId(userId);
  if (customer) {
    return {
      userId,
      role: "customer",
      businessId: null,
      cleanerId: null,
      customerId: customer.id,
    };
  }

  return {
    userId,
    role: "authenticated",
    businessId: null,
    cleanerId: null,
    customerId: null,
  };
}
