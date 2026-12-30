import type { OwnerOnboardingInput } from "@bookflow/shared";

export type BusinessRecord = {
  id: string;
  ownerUserId: string;
  name: string;
  slug: string;
  description: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  timezone: string;
  currency: string;
  isActive: boolean;
};

export type CleanerRecord = {
  id: string;
  businessId: string;
  userId: string | null;
  fullName: string;
  phone: string;
  email: string | null;
  isActive: boolean;
};

export type CustomerRecord = {
  id: string;
  authUserId: string | null;
};

export type AuthRepository = {
  findBusinessByOwnerUserId(ownerUserId: string): Promise<BusinessRecord | null>;
  findBusinessBySlug(slug: string): Promise<BusinessRecord | null>;
  findCleanerByUserId(userId: string): Promise<CleanerRecord | null>;
  /**
   * Links the oldest active, unlinked cleaner with this email to the user.
   * Call only with an email the auth provider has verified.
   */
  linkCleanerByEmail(userId: string, email: string): Promise<CleanerRecord | null>;
  findCustomerByAuthUserId(authUserId: string): Promise<CustomerRecord | null>;
  createOwnerBusiness(
    ownerUserId: string,
    input: OwnerOnboardingInput,
  ): Promise<BusinessRecord>;
};
