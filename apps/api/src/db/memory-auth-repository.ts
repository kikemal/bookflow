import type { OwnerOnboardingInput } from "@bookflow/shared";
import { AppError } from "../errors.js";
import type {
  AuthRepository,
  BusinessRecord,
  CleanerRecord,
  CustomerRecord,
} from "./auth-repository.js";

export class MemoryAuthRepository implements AuthRepository {
  businesses: BusinessRecord[] = [];
  cleaners: CleanerRecord[] = [];
  customers: CustomerRecord[] = [];

  async findBusinessByOwnerUserId(ownerUserId: string) {
    return (
      this.businesses.find((business) => business.ownerUserId === ownerUserId) ?? null
    );
  }

  async findBusinessBySlug(slug: string) {
    return this.businesses.find((business) => business.slug === slug) ?? null;
  }

  async findCleanerByUserId(userId: string) {
    return (
      this.cleaners.find((cleaner) => cleaner.userId === userId && cleaner.isActive) ??
      null
    );
  }

  async linkCleanerByEmail(userId: string, email: string) {
    const cleaner = this.cleaners.find(
      (item) =>
        item.userId === null &&
        item.isActive &&
        item.email?.toLowerCase() === email.toLowerCase(),
    );
    if (!cleaner) {
      return null;
    }
    cleaner.userId = userId;
    return cleaner;
  }

  async findCustomerByAuthUserId(authUserId: string) {
    return (
      this.customers.find((customer) => customer.authUserId === authUserId) ?? null
    );
  }

  async createOwnerBusiness(ownerUserId: string, input: OwnerOnboardingInput) {
    if (await this.findBusinessByOwnerUserId(ownerUserId)) {
      throw new AppError(
        409,
        "OWNER_ALREADY_HAS_BUSINESS",
        "This owner already manages a business.",
      );
    }

    if (await this.findBusinessBySlug(input.slug)) {
      throw new AppError(409, "SLUG_TAKEN", "That business slug is already in use.");
    }

    const business: BusinessRecord = {
      id: crypto.randomUUID(),
      ownerUserId,
      name: input.name,
      slug: input.slug,
      description: input.description ?? null,
      phone: input.phone,
      email: input.email ?? null,
      address: input.address ?? null,
      timezone: input.timezone,
      currency: input.currency,
      isActive: true,
    };

    this.businesses.push(business);
    return business;
  }
}
