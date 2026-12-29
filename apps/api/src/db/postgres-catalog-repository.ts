import type {
  OwnerBusinessUpdateInput,
  ServiceCreateInput,
  ServiceUpdateInput,
} from "@bookflow/shared";
import { AppError } from "../errors.js";
import type { BusinessRecord } from "./auth-repository.js";
import type { CatalogRepository, ServiceRecord } from "./catalog-repository.js";
import { getPool } from "./postgres.js";

function mapBusiness(row: Record<string, unknown>): BusinessRecord {
  return {
    id: String(row.id),
    ownerUserId: String(row.owner_user_id),
    name: String(row.name),
    slug: String(row.slug),
    description: (row.description as string | null) ?? null,
    phone: String(row.phone),
    email: (row.email as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    timezone: String(row.timezone),
    currency: String(row.currency),
    isActive: Boolean(row.is_active),
  };
}

function mapService(row: Record<string, unknown>): ServiceRecord {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    priceMinor: Number(row.price_minor),
    currency: String(row.currency),
    durationMinutes: Number(row.duration_minutes),
    isActive: Boolean(row.is_active),
  };
}

const businessColumns =
  "id, owner_user_id, name, slug, description, phone, email, address, timezone, currency, is_active";
const serviceColumns =
  "id, business_id, name, description, price_minor, currency, duration_minutes, is_active";

export class PostgresCatalogRepository implements CatalogRepository {
  async listActiveBusinesses() {
    const result = await getPool().query(
      `SELECT ${businessColumns} FROM businesses WHERE is_active = true ORDER BY name ASC`,
    );
    return result.rows.map(mapBusiness);
  }

  async findActiveBusinessBySlug(slug: string) {
    const result = await getPool().query(
      `SELECT ${businessColumns} FROM businesses WHERE slug = $1 AND is_active = true`,
      [slug],
    );
    return result.rows[0] ? mapBusiness(result.rows[0]) : null;
  }

  async updateBusinessForOwner(ownerUserId: string, input: OwnerBusinessUpdateInput) {
    const current = await getPool().query(
      `SELECT ${businessColumns} FROM businesses WHERE owner_user_id = $1`,
      [ownerUserId],
    );
    if (!current.rows[0]) {
      return null;
    }

    const business = mapBusiness(current.rows[0]);
    try {
      const result = await getPool().query(
        `UPDATE businesses
         SET name = $2, slug = $3, phone = $4, email = $5, description = $6,
             address = $7, timezone = $8, currency = $9
         WHERE owner_user_id = $1
         RETURNING ${businessColumns}`,
        [
          ownerUserId,
          input.name ?? business.name,
          input.slug ?? business.slug,
          input.phone ?? business.phone,
          input.email === undefined ? business.email : input.email,
          input.description === undefined ? business.description : input.description,
          input.address === undefined ? business.address : input.address,
          input.timezone ?? business.timezone,
          input.currency ?? business.currency,
        ],
      );
      return result.rows[0] ? mapBusiness(result.rows[0]) : null;
    } catch (error) {
      const pgError = error as { code?: string };
      if (pgError.code === "23505") {
        throw new AppError(409, "SLUG_TAKEN", "That business slug is already in use.");
      }
      throw error;
    }
  }

  async listServicesByBusinessId(businessId: string, activeOnly = false) {
    const result = await getPool().query(
      `SELECT ${serviceColumns}
       FROM services
       WHERE business_id = $1 ${activeOnly ? "AND is_active = true" : ""}
       ORDER BY name ASC`,
      [businessId],
    );
    return result.rows.map(mapService);
  }

  async findServiceById(serviceId: string) {
    const result = await getPool().query(
      `SELECT ${serviceColumns} FROM services WHERE id = $1`,
      [serviceId],
    );
    return result.rows[0] ? mapService(result.rows[0]) : null;
  }

  async createService(businessId: string, currency: string, input: ServiceCreateInput) {
    const result = await getPool().query(
      `INSERT INTO services (
         business_id, name, description, price_minor, currency, duration_minutes
       ) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${serviceColumns}`,
      [
        businessId,
        input.name,
        input.description ?? null,
        input.priceMinor,
        currency,
        input.durationMinutes,
      ],
    );
    return mapService(result.rows[0]);
  }

  async updateServiceForBusiness(
    businessId: string,
    serviceId: string,
    input: ServiceUpdateInput,
  ) {
    const current = await getPool().query(
      `SELECT ${serviceColumns} FROM services WHERE id = $1 AND business_id = $2`,
      [serviceId, businessId],
    );
    if (!current.rows[0]) {
      return null;
    }

    const service = mapService(current.rows[0]);
    const result = await getPool().query(
      `UPDATE services
       SET name = $3, description = $4, price_minor = $5, duration_minutes = $6
       WHERE id = $1 AND business_id = $2
       RETURNING ${serviceColumns}`,
      [
        serviceId,
        businessId,
        input.name ?? service.name,
        input.description === undefined ? service.description : input.description,
        input.priceMinor ?? service.priceMinor,
        input.durationMinutes ?? service.durationMinutes,
      ],
    );
    return result.rows[0] ? mapService(result.rows[0]) : null;
  }

  async deactivateServiceForBusiness(businessId: string, serviceId: string) {
    const result = await getPool().query(
      `UPDATE services
       SET is_active = false
       WHERE id = $1 AND business_id = $2
       RETURNING ${serviceColumns}`,
      [serviceId, businessId],
    );
    return result.rows[0] ? mapService(result.rows[0]) : null;
  }
}
