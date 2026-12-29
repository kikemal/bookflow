import {
  serviceCreateSchema,
  serviceUpdateSchema,
  type OwnerBusinessUpdateInput,
  ownerBusinessUpdateSchema,
} from "@bookflow/shared";
import type { AuthRepository } from "../../db/auth-repository.js";
import type { CatalogRepository, ServiceRecord } from "../../db/catalog-repository.js";
import { AppError } from "../../errors.js";

function validationError(issues: { path: PropertyKey[]; message: string }[]) {
  return new AppError(
    422,
    "VALIDATION_ERROR",
    "Please check the submitted information.",
    issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  );
}

async function requireOwnerBusiness(
  authRepository: AuthRepository,
  ownerUserId: string,
) {
  const business = await authRepository.findBusinessByOwnerUserId(ownerUserId);
  if (!business) {
    throw new AppError(
      404,
      "BUSINESS_NOT_FOUND",
      "No business is linked to this owner.",
    );
  }
  return business;
}

export async function updateOwnerBusiness(
  authRepository: AuthRepository,
  catalogRepository: CatalogRepository,
  ownerUserId: string,
  body: unknown,
) {
  const parsed = ownerBusinessUpdateSchema.safeParse(body);
  if (!parsed.success) {
    throw validationError(parsed.error.issues);
  }

  await requireOwnerBusiness(authRepository, ownerUserId);
  const updated = await catalogRepository.updateBusinessForOwner(
    ownerUserId,
    parsed.data as OwnerBusinessUpdateInput,
  );
  if (!updated) {
    throw new AppError(
      404,
      "BUSINESS_NOT_FOUND",
      "No business is linked to this owner.",
    );
  }
  return updated;
}

export async function listOwnerServices(
  authRepository: AuthRepository,
  catalogRepository: CatalogRepository,
  ownerUserId: string,
) {
  const business = await requireOwnerBusiness(authRepository, ownerUserId);
  return catalogRepository.listServicesByBusinessId(business.id, false);
}

export async function createOwnerService(
  authRepository: AuthRepository,
  catalogRepository: CatalogRepository,
  ownerUserId: string,
  body: unknown,
) {
  const parsed = serviceCreateSchema.safeParse(body);
  if (!parsed.success) {
    throw validationError(parsed.error.issues);
  }

  const business = await requireOwnerBusiness(authRepository, ownerUserId);
  return catalogRepository.createService(business.id, business.currency, parsed.data);
}

export async function updateOwnerService(
  authRepository: AuthRepository,
  catalogRepository: CatalogRepository,
  ownerUserId: string,
  serviceId: string,
  body: unknown,
) {
  const parsed = serviceUpdateSchema.safeParse(body);
  if (!parsed.success) {
    throw validationError(parsed.error.issues);
  }

  const business = await requireOwnerBusiness(authRepository, ownerUserId);
  const updated = await catalogRepository.updateServiceForBusiness(
    business.id,
    serviceId,
    parsed.data,
  );
  if (!updated) {
    throw new AppError(404, "SERVICE_NOT_FOUND", "Service not found.");
  }
  return updated;
}

export async function deactivateOwnerService(
  authRepository: AuthRepository,
  catalogRepository: CatalogRepository,
  ownerUserId: string,
  serviceId: string,
) {
  const business = await requireOwnerBusiness(authRepository, ownerUserId);
  const updated = await catalogRepository.deactivateServiceForBusiness(
    business.id,
    serviceId,
  );
  if (!updated) {
    throw new AppError(404, "SERVICE_NOT_FOUND", "Service not found.");
  }
  return updated;
}

export async function assertServiceBookable(
  catalogRepository: CatalogRepository,
  businessId: string,
  serviceId: string,
): Promise<ServiceRecord> {
  const service = await catalogRepository.findServiceById(serviceId);
  if (!service || service.businessId !== businessId || !service.isActive) {
    throw new AppError(
      409,
      "SERVICE_NOT_BOOKABLE",
      "That service is not available for new bookings.",
    );
  }
  return service;
}
