import type pg from "pg";
import type {
  BookingRecord,
  BookingRepository,
  BookingStatus,
  CreateBookingRecordInput,
  GuestAccessRecord,
} from "./booking-repository.js";
import { getPool, inTransaction } from "./postgres.js";

function toIso(value: unknown) {
  return new Date(value as string | Date).toISOString();
}

function mapBooking(row: Record<string, unknown>): BookingRecord {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    businessName: String(row.business_name),
    businessTimezone: String(row.business_timezone),
    serviceId: row.service_id ? String(row.service_id) : null,
    customerId: String(row.customer_id),
    status: row.status as BookingStatus,
    requestedStartAt: toIso(row.requested_start_at),
    serviceNameSnapshot: String(row.service_name_snapshot),
    priceMinorSnapshot: Number(row.price_minor_snapshot),
    currencySnapshot: String(row.currency_snapshot),
    durationMinutesSnapshot: Number(row.duration_minutes_snapshot),
    addressSnapshot: String(row.address_snapshot),
    instructions: (row.instructions as string | null) ?? null,
    customerNameSnapshot: String(row.customer_name_snapshot),
    customerPhoneSnapshot: String(row.customer_phone_snapshot),
    customerEmailSnapshot: (row.customer_email_snapshot as string | null) ?? null,
    createdAt: toIso(row.created_at),
  };
}

function selectBookings(source: string) {
  return `
    SELECT b.id, b.business_id, b.service_id, b.customer_id, b.status,
      b.requested_start_at, b.service_name_snapshot, b.price_minor_snapshot,
      b.currency_snapshot, b.duration_minutes_snapshot, b.address_snapshot,
      b.instructions, b.customer_name_snapshot, b.customer_phone_snapshot,
      b.customer_email_snapshot, b.created_at,
      biz.name AS business_name, biz.timezone AS business_timezone
    FROM ${source} b
    JOIN businesses biz ON biz.id = b.business_id
  `;
}

async function resolveCustomerId(
  client: pg.PoolClient,
  input: CreateBookingRecordInput,
) {
  // ON CONFLICT keeps concurrent first bookings from the same account safe.
  // NULL auth_user_id values never conflict, so each guest gets a new row.
  const result = await client.query(
    `INSERT INTO customers (auth_user_id, full_name, email, phone)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (auth_user_id) DO UPDATE SET auth_user_id = EXCLUDED.auth_user_id
     RETURNING id`,
    [
      input.authUserId,
      input.customerNameSnapshot,
      input.customerEmailSnapshot,
      input.customerPhoneSnapshot,
    ],
  );
  return String(result.rows[0].id);
}

export class PostgresBookingRepository implements BookingRepository {
  async findCustomerByAuthUserId(authUserId: string) {
    const result = await getPool().query(
      `SELECT id FROM customers WHERE auth_user_id = $1`,
      [authUserId],
    );
    return result.rows[0] ? { id: String(result.rows[0].id) } : null;
  }

  async createBooking(input: CreateBookingRecordInput) {
    return inTransaction(async (client) => {
      const customerId = await resolveCustomerId(client, input);
      const result = await client.query(
        `WITH created AS (
           INSERT INTO bookings (
             business_id, service_id, customer_id, status, requested_start_at,
             service_name_snapshot, price_minor_snapshot, currency_snapshot,
             duration_minutes_snapshot, address_snapshot, instructions,
             customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot
           ) VALUES ($1,$2,$3,'pending',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           RETURNING *
         )
         ${selectBookings("created")}`,
        [
          input.businessId,
          input.serviceId,
          customerId,
          input.requestedStartAt,
          input.serviceNameSnapshot,
          input.priceMinorSnapshot,
          input.currencySnapshot,
          input.durationMinutesSnapshot,
          input.addressSnapshot,
          input.instructions,
          input.customerNameSnapshot,
          input.customerPhoneSnapshot,
          input.customerEmailSnapshot,
        ],
      );
      const booking = mapBooking(result.rows[0]);
      await client.query(
        `INSERT INTO booking_status_history (
           business_id, booking_id, from_status, to_status, changed_by_user_id, changed_by_role
         ) VALUES ($1, $2, NULL, 'pending', $3, $4)`,
        [booking.businessId, booking.id, input.authUserId, input.changedByRole],
      );
      if (input.guestAccess) {
        await client.query(
          `INSERT INTO guest_booking_access (booking_id, token_hash, expires_at)
           VALUES ($1, $2, $3)`,
          [booking.id, input.guestAccess.tokenHash, input.guestAccess.expiresAt],
        );
      }
      return booking;
    });
  }

  async findGuestAccessByHash(tokenHash: string): Promise<GuestAccessRecord | null> {
    const result = await getPool().query(
      `SELECT booking_id, token_hash, expires_at, revoked_at
       FROM guest_booking_access
       WHERE token_hash = $1`,
      [tokenHash],
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      bookingId: String(row.booking_id),
      tokenHash: String(row.token_hash),
      expiresAt: toIso(row.expires_at),
      revokedAt: row.revoked_at ? toIso(row.revoked_at) : null,
    };
  }

  async findBookingById(bookingId: string) {
    const result = await getPool().query(
      `${selectBookings("bookings")} WHERE b.id = $1`,
      [bookingId],
    );
    return result.rows[0] ? mapBooking(result.rows[0]) : null;
  }

  async findBookingForCustomer(bookingId: string, customerId: string) {
    const result = await getPool().query(
      `${selectBookings("bookings")} WHERE b.id = $1 AND b.customer_id = $2`,
      [bookingId, customerId],
    );
    return result.rows[0] ? mapBooking(result.rows[0]) : null;
  }

  async listBookingsByCustomerId(customerId: string) {
    const result = await getPool().query(
      `${selectBookings("bookings")}
       WHERE b.customer_id = $1
       ORDER BY b.created_at DESC`,
      [customerId],
    );
    return result.rows.map(mapBooking);
  }

  async listBookingsForBusiness(businessId: string, status?: BookingStatus) {
    const result = await getPool().query(
      `${selectBookings("bookings")}
       WHERE b.business_id = $1 AND ($2::text IS NULL OR b.status = $2::text)
       ORDER BY b.requested_start_at, b.id`,
      [businessId, status ?? null],
    );
    return result.rows.map(mapBooking);
  }

  async findBookingForBusiness(bookingId: string, businessId: string) {
    const result = await getPool().query(
      `${selectBookings("bookings")} WHERE b.id = $1 AND b.business_id = $2`,
      [bookingId, businessId],
    );
    return result.rows[0] ? mapBooking(result.rows[0]) : null;
  }

  async cancelPendingBooking(input: {
    bookingId: string;
    customerId: string;
    changedByUserId: string | null;
    changedByRole: string;
  }) {
    return inTransaction(async (client) => {
      const result = await client.query(
        `WITH cancelled AS (
           UPDATE bookings
           SET status = 'cancelled',
               cancelled_by_role = $3,
               cancelled_at = NOW()
           WHERE id = $1 AND customer_id = $2 AND status = 'pending'
           RETURNING *
         )
         ${selectBookings("cancelled")}`,
        [input.bookingId, input.customerId, input.changedByRole],
      );
      if (!result.rows[0]) {
        return null;
      }
      const booking = mapBooking(result.rows[0]);
      await client.query(
        `INSERT INTO booking_status_history (
           business_id, booking_id, from_status, to_status, changed_by_user_id, changed_by_role
         ) VALUES ($1, $2, 'pending', 'cancelled', $3, $4)`,
        [booking.businessId, booking.id, input.changedByUserId, input.changedByRole],
      );
      return booking;
    });
  }
}
