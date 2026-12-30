import type {
  CleanerCreateInput,
  CleanerUpdateInput,
  DayHours,
} from "@bookflow/shared";
import type pg from "pg";
import { AppError } from "../errors.js";
import { cleanerColumns, mapCleaner } from "./postgres-auth-repository.js";
import { getPool, inTransaction } from "./postgres.js";
import type { TeamRepository, UnavailabilityRecord } from "./team-repository.js";

export function mapDay(row: Record<string, unknown>): DayHours {
  const isOpen = Boolean(row.is_open);
  return {
    weekday: Number(row.weekday),
    isOpen,
    start: isOpen ? String(row.starts_at).slice(0, 5) : null,
    end: isOpen ? String(row.ends_at).slice(0, 5) : null,
  };
}

function mapUnavailability(row: Record<string, unknown>): UnavailabilityRecord {
  return {
    id: String(row.id),
    cleanerId: String(row.cleaner_id),
    startsAt: new Date(row.starts_at as string | Date).toISOString(),
    endsAt: new Date(row.ends_at as string | Date).toISOString(),
    reason: (row.reason as string | null) ?? null,
  };
}

/** Column arrays for unnest. Closed days keep placeholder times (NOT NULL columns). */
function dayColumns(hours: DayHours[]) {
  return [
    hours.map((day) => day.weekday),
    hours.map((day) => (day.isOpen && day.start) || "00:00"),
    hours.map((day) => (day.isOpen && day.end) || "00:00"),
    hours.map((day) => day.isOpen),
  ];
}

/** Serializes email changes within one business, then checks for a duplicate. */
async function assertEmailFree(
  client: pg.PoolClient,
  businessId: string,
  email: string,
  exceptCleanerId: string | null,
) {
  await client.query(`SELECT 1 FROM businesses WHERE id = $1 FOR NO KEY UPDATE`, [
    businessId,
  ]);
  const existing = await client.query(
    `SELECT 1 FROM cleaners
     WHERE business_id = $1 AND is_active AND lower(email) = lower($2)
       AND ($3::uuid IS NULL OR id <> $3::uuid)`,
    [businessId, email, exceptCleanerId],
  );
  if (existing.rows[0]) {
    throw new AppError(
      409,
      "CLEANER_EMAIL_TAKEN",
      "An active cleaner already uses that email.",
    );
  }
}

export class PostgresTeamRepository implements TeamRepository {
  async listCleaners(businessId: string) {
    const result = await getPool().query(
      `SELECT ${cleanerColumns} FROM cleaners
       WHERE business_id = $1
       ORDER BY is_active DESC, full_name, id`,
      [businessId],
    );
    return result.rows.map(mapCleaner);
  }

  async findCleaner(businessId: string, cleanerId: string) {
    const result = await getPool().query(
      `SELECT ${cleanerColumns} FROM cleaners WHERE id = $1 AND business_id = $2`,
      [cleanerId, businessId],
    );
    return result.rows[0] ? mapCleaner(result.rows[0]) : null;
  }

  async createCleaner(businessId: string, input: CleanerCreateInput) {
    return inTransaction(async (client) => {
      if (input.email) {
        await assertEmailFree(client, businessId, input.email, null);
      }
      const result = await client.query(
        `INSERT INTO cleaners (business_id, full_name, phone, email)
         VALUES ($1, $2, $3, $4)
         RETURNING ${cleanerColumns}`,
        [businessId, input.fullName, input.phone, input.email ?? null],
      );
      return mapCleaner(result.rows[0]);
    });
  }

  async updateCleaner(
    businessId: string,
    cleanerId: string,
    input: CleanerUpdateInput,
  ) {
    return inTransaction(async (client) => {
      if (input.email) {
        await assertEmailFree(client, businessId, input.email, cleanerId);
      }
      const result = await client.query(
        `UPDATE cleaners
         SET full_name = COALESCE($3, full_name),
             phone = COALESCE($4, phone),
             email = CASE WHEN $5::boolean THEN $6::text ELSE email END,
             user_id = CASE
               WHEN $5::boolean AND lower(email) IS DISTINCT FROM lower($6::text)
               THEN NULL ELSE user_id END
         WHERE id = $1 AND business_id = $2 AND is_active
         RETURNING ${cleanerColumns}`,
        [
          cleanerId,
          businessId,
          input.fullName ?? null,
          input.phone ?? null,
          input.email !== undefined,
          input.email ?? null,
        ],
      );
      return result.rows[0] ? mapCleaner(result.rows[0]) : null;
    });
  }

  async deactivateCleaner(businessId: string, cleanerId: string) {
    const result = await getPool().query(
      `UPDATE cleaners SET is_active = false, user_id = NULL
       WHERE id = $1 AND business_id = $2
       RETURNING ${cleanerColumns}`,
      [cleanerId, businessId],
    );
    return result.rows[0] ? mapCleaner(result.rows[0]) : null;
  }

  async getBusinessHours(businessId: string) {
    const result = await getPool().query(
      `SELECT weekday, opens_at AS starts_at, closes_at AS ends_at,
              NOT is_closed AS is_open
       FROM business_hours WHERE business_id = $1`,
      [businessId],
    );
    return result.rows.map(mapDay);
  }

  async setBusinessHours(businessId: string, hours: DayHours[]) {
    await getPool().query(
      `INSERT INTO business_hours (business_id, weekday, opens_at, closes_at, is_closed)
       SELECT $1, d.weekday, d.starts_at, d.ends_at, NOT d.is_open
       FROM unnest($2::smallint[], $3::time[], $4::time[], $5::boolean[])
         AS d(weekday, starts_at, ends_at, is_open)
       ON CONFLICT (business_id, weekday) DO UPDATE
       SET opens_at = EXCLUDED.opens_at,
           closes_at = EXCLUDED.closes_at,
           is_closed = EXCLUDED.is_closed`,
      [businessId, ...dayColumns(hours)],
    );
  }

  async getCleanerHours(businessId: string, cleanerId: string) {
    const result = await getPool().query(
      `SELECT h.weekday, h.starts_at, h.ends_at, h.is_working AS is_open
       FROM cleaner_working_hours h
       JOIN cleaners c ON c.id = h.cleaner_id
       WHERE h.cleaner_id = $1 AND c.business_id = $2`,
      [cleanerId, businessId],
    );
    return result.rows.map(mapDay);
  }

  async setCleanerHours(businessId: string, cleanerId: string, hours: DayHours[]) {
    await getPool().query(
      `INSERT INTO cleaner_working_hours
         (cleaner_id, weekday, starts_at, ends_at, is_working)
       SELECT c.id, d.weekday, d.starts_at, d.ends_at, d.is_open
       FROM cleaners c
       CROSS JOIN unnest($3::smallint[], $4::time[], $5::time[], $6::boolean[])
         AS d(weekday, starts_at, ends_at, is_open)
       WHERE c.id = $1 AND c.business_id = $2
       ON CONFLICT (cleaner_id, weekday) DO UPDATE
       SET starts_at = EXCLUDED.starts_at,
           ends_at = EXCLUDED.ends_at,
           is_working = EXCLUDED.is_working`,
      [cleanerId, businessId, ...dayColumns(hours)],
    );
  }

  async listUnavailability(businessId: string, cleanerId: string) {
    const result = await getPool().query(
      `SELECT id, cleaner_id, starts_at, ends_at, reason
       FROM cleaner_unavailability
       WHERE cleaner_id = $1 AND business_id = $2 AND ends_at > NOW()
       ORDER BY starts_at, id`,
      [cleanerId, businessId],
    );
    return result.rows.map(mapUnavailability);
  }

  async addUnavailability(
    businessId: string,
    cleanerId: string,
    input: { startsAt: string; endsAt: string; reason: string | null },
  ) {
    // The composite foreign key rejects a cleaner from another business.
    const result = await getPool().query(
      `INSERT INTO cleaner_unavailability
         (business_id, cleaner_id, starts_at, ends_at, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, cleaner_id, starts_at, ends_at, reason`,
      [businessId, cleanerId, input.startsAt, input.endsAt, input.reason],
    );
    return mapUnavailability(result.rows[0]);
  }

  async removeUnavailability(
    businessId: string,
    cleanerId: string,
    unavailabilityId: string,
  ) {
    const result = await getPool().query(
      `DELETE FROM cleaner_unavailability
       WHERE id = $1 AND cleaner_id = $2 AND business_id = $3`,
      [unavailabilityId, cleanerId, businessId],
    );
    return Boolean(result.rowCount);
  }
}
