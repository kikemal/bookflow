import type { OwnerOnboardingInput } from "@bookflow/shared";
import { AppError } from "../errors.js";
import type {
  AuthRepository,
  BusinessRecord,
  CleanerRecord,
  CustomerRecord,
} from "./auth-repository.js";
import { getPool, inTransaction } from "./postgres.js";

export const cleanerColumns =
  "id, business_id, user_id, full_name, phone, email, is_active";

export function mapCleaner(row: Record<string, unknown>): CleanerRecord {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    userId: row.user_id ? String(row.user_id) : null,
    fullName: String(row.full_name),
    phone: String(row.phone),
    email: (row.email as string | null) ?? null,
    isActive: Boolean(row.is_active),
  };
}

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

export class PostgresAuthRepository implements AuthRepository {
  async findBusinessByOwnerUserId(ownerUserId: string) {
    const result = await getPool().query(
      `SELECT id, owner_user_id, name, slug, description, phone, email, address, timezone, currency, is_active
       FROM businesses
       WHERE owner_user_id = $1`,
      [ownerUserId],
    );
    return result.rows[0] ? mapBusiness(result.rows[0]) : null;
  }

  async findBusinessBySlug(slug: string) {
    const result = await getPool().query(
      `SELECT id, owner_user_id, name, slug, description, phone, email, address, timezone, currency, is_active
       FROM businesses
       WHERE slug = $1`,
      [slug],
    );
    return result.rows[0] ? mapBusiness(result.rows[0]) : null;
  }

  async findCleanerByUserId(userId: string): Promise<CleanerRecord | null> {
    const result = await getPool().query(
      `SELECT ${cleanerColumns}
       FROM cleaners
       WHERE user_id = $1 AND is_active = true`,
      [userId],
    );
    return result.rows[0] ? mapCleaner(result.rows[0]) : null;
  }

  async linkCleanerByEmail(userId: string, email: string) {
    // Most callers are customers, so avoid a transaction when nothing matches.
    const candidate = await getPool().query(
      `SELECT 1 FROM cleaners
       WHERE user_id IS NULL AND is_active AND lower(email) = lower($1)
       LIMIT 1`,
      [email],
    );
    if (!candidate.rows[0]) {
      // A parallel request may have linked this user a moment ago.
      return this.findCleanerByUserId(userId);
    }

    return inTransaction(async (client) => {
      // One link per user, even when several requests arrive together.
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
        userId,
      ]);
      const linked = await client.query(
        `SELECT ${cleanerColumns} FROM cleaners WHERE user_id = $1 AND is_active`,
        [userId],
      );
      if (linked.rows[0]) {
        return mapCleaner(linked.rows[0]);
      }
      const result = await client.query(
        `UPDATE cleaners SET user_id = $1
         WHERE id = (
           SELECT id FROM cleaners
           WHERE user_id IS NULL AND is_active AND lower(email) = lower($2)
           ORDER BY created_at, id
           LIMIT 1
           FOR UPDATE
         )
         RETURNING ${cleanerColumns}`,
        [userId, email],
      );
      return result.rows[0] ? mapCleaner(result.rows[0]) : null;
    });
  }

  async findCustomerByAuthUserId(authUserId: string): Promise<CustomerRecord | null> {
    const result = await getPool().query(
      `SELECT id, auth_user_id
       FROM customers
       WHERE auth_user_id = $1`,
      [authUserId],
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }

    return {
      id: String(row.id),
      authUserId: row.auth_user_id ? String(row.auth_user_id) : null,
    };
  }

  async createOwnerBusiness(ownerUserId: string, input: OwnerOnboardingInput) {
    try {
      const result = await getPool().query(
        `INSERT INTO businesses (
           owner_user_id, name, slug, description, phone, email, address, timezone, currency
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, owner_user_id, name, slug, description, phone, email, address, timezone, currency, is_active`,
        [
          ownerUserId,
          input.name,
          input.slug,
          input.description ?? null,
          input.phone,
          input.email ?? null,
          input.address ?? null,
          input.timezone,
          input.currency,
        ],
      );
      return mapBusiness(result.rows[0]);
    } catch (error) {
      const pgError = error as { code?: string; constraint?: string };
      if (
        pgError.code === "23505" &&
        pgError.constraint === "businesses_owner_user_id_key"
      ) {
        throw new AppError(
          409,
          "OWNER_ALREADY_HAS_BUSINESS",
          "This owner already manages a business.",
        );
      }
      if (pgError.code === "23505") {
        throw new AppError(409, "SLUG_TAKEN", "That business slug is already in use.");
      }
      throw error;
    }
  }
}
