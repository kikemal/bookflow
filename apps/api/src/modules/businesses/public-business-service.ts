import type { BusinessRecord } from "../../db/auth-repository.js";
import type { CatalogRepository } from "../../db/catalog-repository.js";
import { AppError } from "../../errors.js";

export function toPublicBusiness(business: BusinessRecord) {
  return {
    id: business.id,
    name: business.name,
    slug: business.slug,
    description: business.description,
    phone: business.phone,
    email: business.email,
    address: business.address,
    timezone: business.timezone,
    currency: business.currency,
  };
}

export async function listPublicBusinesses(repository: CatalogRepository) {
  const businesses = await repository.listActiveBusinesses();
  return businesses.map(toPublicBusiness);
}

export async function getPublicBusiness(repository: CatalogRepository, slug: string) {
  const business = await repository.findActiveBusinessBySlug(slug);
  if (!business) {
    throw new AppError(404, "BUSINESS_NOT_FOUND", "Business not found.");
  }
  return toPublicBusiness(business);
}

export async function listPublicServices(repository: CatalogRepository, slug: string) {
  const business = await repository.findActiveBusinessBySlug(slug);
  if (!business) {
    throw new AppError(404, "BUSINESS_NOT_FOUND", "Business not found.");
  }

  const services = await repository.listServicesByBusinessId(business.id, true);
  return services.map((service) => ({
    id: service.id,
    name: service.name,
    description: service.description,
    priceMinor: service.priceMinor,
    currency: service.currency,
    durationMinutes: service.durationMinutes,
  }));
}
