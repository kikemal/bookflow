import type {
  OwnerBusinessUpdateInput,
  ServiceCreateInput,
  ServiceUpdateInput,
} from "@bookflow/shared";
import { AppError } from "../errors.js";
import type { CatalogRepository, ServiceRecord } from "./catalog-repository.js";
import { MemoryAuthRepository } from "./memory-auth-repository.js";

export class MemoryStore extends MemoryAuthRepository implements CatalogRepository {
  services: ServiceRecord[] = [];

  async listActiveBusinesses() {
    return this.businesses.filter((business) => business.isActive);
  }

  async findActiveBusinessBySlug(slug: string) {
    return (
      this.businesses.find((business) => business.slug === slug && business.isActive) ??
      null
    );
  }

  async updateBusinessForOwner(ownerUserId: string, input: OwnerBusinessUpdateInput) {
    const business = await this.findBusinessByOwnerUserId(ownerUserId);
    if (!business) {
      return null;
    }

    if (input.slug && input.slug !== business.slug) {
      const existing = await this.findBusinessBySlug(input.slug);
      if (existing) {
        throw new AppError(409, "SLUG_TAKEN", "That business slug is already in use.");
      }
    }

    Object.assign(business, {
      name: input.name ?? business.name,
      slug: input.slug ?? business.slug,
      phone: input.phone ?? business.phone,
      email: input.email === undefined ? business.email : input.email,
      description:
        input.description === undefined ? business.description : input.description,
      address: input.address === undefined ? business.address : input.address,
      timezone: input.timezone ?? business.timezone,
      currency: input.currency ?? business.currency,
    });

    return business;
  }

  async listServicesByBusinessId(businessId: string, activeOnly = false) {
    return this.services.filter(
      (service) =>
        service.businessId === businessId && (!activeOnly || service.isActive),
    );
  }

  async findServiceById(serviceId: string) {
    return this.services.find((service) => service.id === serviceId) ?? null;
  }

  async createService(businessId: string, currency: string, input: ServiceCreateInput) {
    const service: ServiceRecord = {
      id: crypto.randomUUID(),
      businessId,
      name: input.name,
      description: input.description ?? null,
      priceMinor: input.priceMinor,
      currency,
      durationMinutes: input.durationMinutes,
      isActive: true,
    };
    this.services.push(service);
    return service;
  }

  async updateServiceForBusiness(
    businessId: string,
    serviceId: string,
    input: ServiceUpdateInput,
  ) {
    const service = this.services.find(
      (item) => item.id === serviceId && item.businessId === businessId,
    );
    if (!service) {
      return null;
    }

    Object.assign(service, {
      name: input.name ?? service.name,
      description:
        input.description === undefined ? service.description : input.description,
      priceMinor: input.priceMinor ?? service.priceMinor,
      durationMinutes: input.durationMinutes ?? service.durationMinutes,
    });
    return service;
  }

  async deactivateServiceForBusiness(businessId: string, serviceId: string) {
    const service = this.services.find(
      (item) => item.id === serviceId && item.businessId === businessId,
    );
    if (!service) {
      return null;
    }
    service.isActive = false;
    return service;
  }
}
