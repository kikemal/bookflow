import type {
  OwnerBusinessUpdateInput,
  ServiceCreateInput,
  ServiceUpdateInput,
} from "@bookflow/shared";
import type { BusinessRecord } from "./auth-repository.js";

export type ServiceRecord = {
  id: string;
  businessId: string;
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  isActive: boolean;
};

export type CatalogRepository = {
  listActiveBusinesses(): Promise<BusinessRecord[]>;
  findActiveBusinessBySlug(slug: string): Promise<BusinessRecord | null>;
  updateBusinessForOwner(
    ownerUserId: string,
    input: OwnerBusinessUpdateInput,
  ): Promise<BusinessRecord | null>;
  listServicesByBusinessId(
    businessId: string,
    activeOnly?: boolean,
  ): Promise<ServiceRecord[]>;
  findServiceById(serviceId: string): Promise<ServiceRecord | null>;
  createService(
    businessId: string,
    currency: string,
    input: ServiceCreateInput,
  ): Promise<ServiceRecord>;
  updateServiceForBusiness(
    businessId: string,
    serviceId: string,
    input: ServiceUpdateInput,
  ): Promise<ServiceRecord | null>;
  deactivateServiceForBusiness(
    businessId: string,
    serviceId: string,
  ): Promise<ServiceRecord | null>;
};
