import type {
  BookingHistoryEntry,
  BookingPayment,
  CancellationRequest,
  OwnerBookingsQuery,
  PaymentMethod,
} from "@bookflow/shared";
import type pg from "pg";
import { scheduleConflict } from "../modules/bookings/schedule.js";
import type {
  ApprovalContext,
  BookingRecord,
  BookingRepository,
  BookingStatus,
  CleanerJobScope,
  CreateBookingRecordInput,
  GuestAccessRecord,
} from "./booking-repository.js";
import { cleanerColumns, mapCleaner } from "./postgres-auth-repository.js";
import { mapDay } from "./postgres-team-repository.js";
import { getPool, inTransaction } from "./postgres.js";

function toIso(value: unknown) {
  return new Date(value as string | Date).toISOString();
}

function toIsoOrNull(value: unknown) {
  return value ? toIso(value) : null;
}

function mapPeriod(row: Record<string, unknown>) {
  return { startsAt: toIso(row.starts_at), endsAt: toIso(row.ends_at) };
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
    assignedCleaner: row.assigned_cleaner_id
      ? { id: String(row.assigned_cleaner_id), fullName: String(row.cleaner_name) }
      : null,
    scheduledStartAt: toIsoOrNull(row.scheduled_start_at),
    scheduledEndAt: toIsoOrNull(row.scheduled_end_at),
    rejectionReason: (row.rejection_reason as string | null) ?? null,
    cancellationReason: (row.cancellation_reason as string | null) ?? null,
    cancellationRequest: row.request_status
      ? {
          status: row.request_status as CancellationRequest["status"],
          reason: (row.request_reason as string | null) ?? null,
          decisionReason: (row.request_decision_reason as string | null) ?? null,
          requestedAt: toIso(row.request_requested_at),
          decidedAt: toIsoOrNull(row.request_decided_at),
        }
      : null,
    payment: row.payment_status
      ? {
          status: row.payment_status as BookingPayment["status"],
          amountMinor: Number(row.payment_amount_minor),
          currency: String(row.payment_currency),
          method: (row.payment_method as PaymentMethod | null) ?? null,
          paidAt: toIsoOrNull(row.payment_paid_at),
        }
      : null,
  };
}

function selectBookings(source: string) {
  return `
    SELECT b.id, b.business_id, b.service_id, b.customer_id, b.status,
      b.requested_start_at, b.service_name_snapshot, b.price_minor_snapshot,
      b.currency_snapshot, b.duration_minutes_snapshot, b.address_snapshot,
      b.instructions, b.customer_name_snapshot, b.customer_phone_snapshot,
      b.customer_email_snapshot, b.created_at, b.assigned_cleaner_id,
      b.scheduled_start_at, b.scheduled_end_at, b.rejection_reason,
      biz.name AS business_name, biz.timezone AS business_timezone,
      c.full_name AS cleaner_name,
      (SELECT h.note FROM booking_status_history h
       WHERE h.booking_id = b.id AND h.to_status = 'cancelled'
       LIMIT 1) AS cancellation_reason,
      r.status AS request_status, r.reason AS request_reason,
      r.decision_reason AS request_decision_reason,
      r.requested_at AS request_requested_at, r.decided_at AS request_decided_at,
      p.status AS payment_status, p.amount_minor AS payment_amount_minor,
      p.currency AS payment_currency, p.method AS payment_method,
      p.paid_at AS payment_paid_at
    FROM ${source} b
    JOIN businesses biz ON biz.id = b.business_id
    LEFT JOIN cleaners c ON c.id = b.assigned_cleaner_id
    LEFT JOIN payments p ON p.booking_id = b.id
    LEFT JOIN LATERAL (
      SELECT * FROM cancellation_requests cr
      WHERE cr.booking_id = b.id
      ORDER BY cr.status = 'pending' DESC, cr.requested_at DESC
      LIMIT 1
    ) r ON true
  `;
}

/**
 * Locks the booking row, then reads it. Every status change starts here, so changes to
 * one booking run one at a time and each sees the result of the previous one.
 */
async function lockBooking(
  client: pg.PoolClient,
  bookingId: string,
  scope: { businessId: string } | { customerId: string } | CleanerJobScope,
) {
  const locked = await client.query(
    `SELECT 1 FROM bookings
     WHERE id = $1
       AND ($2::uuid IS NULL OR business_id = $2)
       AND ($3::uuid IS NULL OR customer_id = $3)
       AND ($4::uuid IS NULL OR assigned_cleaner_id = $4)
     FOR UPDATE`,
    [
      bookingId,
      "businessId" in scope ? scope.businessId : null,
      "customerId" in scope ? scope.customerId : null,
      "cleanerId" in scope ? scope.cleanerId : null,
    ],
  );
  return locked.rows[0] ? readBooking(client, bookingId) : null;
}

async function readBooking(client: pg.PoolClient, bookingId: string) {
  const result = await client.query(`${selectBookings("bookings")} WHERE b.id = $1`, [
    bookingId,
  ]);
  return mapBooking(result.rows[0]);
}

async function addHistory(
  client: pg.PoolClient,
  booking: BookingRecord,
  to: BookingStatus,
  changedBy: { userId: string; role: "owner" | "cleaner" },
  note: string | null,
) {
  await client.query(
    `INSERT INTO booking_status_history (
       business_id, booking_id, from_status, to_status,
       changed_by_user_id, changed_by_role, note
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      booking.businessId,
      booking.id,
      booking.status,
      to,
      changedBy.userId,
      changedBy.role,
      note,
    ],
  );
}

/** Reads the facts for an approval. The cleaner lock is held until commit. */
async function readApprovalContext(
  client: pg.PoolClient,
  booking: BookingRecord,
  cleanerId: string,
): Promise<ApprovalContext> {
  // FOR UPDATE also blocks deactivation and new unavailable periods for this cleaner.
  const cleaner = await client.query(
    `SELECT ${cleanerColumns} FROM cleaners
     WHERE id = $1 AND business_id = $2 FOR UPDATE`,
    [cleanerId, booking.businessId],
  );
  if (!cleaner.rows[0]) {
    return {
      booking,
      cleaner: null,
      businessHours: [],
      cleanerHours: [],
      unavailability: [],
      activeJobs: [],
    };
  }

  const businessHours = await client.query(
    `SELECT weekday, opens_at AS starts_at, closes_at AS ends_at,
            NOT is_closed AS is_open
     FROM business_hours WHERE business_id = $1`,
    [booking.businessId],
  );
  const cleanerHours = await client.query(
    `SELECT weekday, starts_at, ends_at, is_working AS is_open
     FROM cleaner_working_hours WHERE cleaner_id = $1`,
    [cleanerId],
  );
  const unavailability = await client.query(
    `SELECT starts_at, ends_at FROM cleaner_unavailability
     WHERE cleaner_id = $1 AND business_id = $2 AND ends_at > NOW()`,
    [cleanerId, booking.businessId],
  );
  const activeJobs = await client.query(
    `SELECT scheduled_start_at AS starts_at, scheduled_end_at AS ends_at
     FROM bookings
     WHERE assigned_cleaner_id = $1 AND business_id = $2 AND id <> $3
       AND status IN ('confirmed', 'in_progress') AND scheduled_end_at > NOW()`,
    [cleanerId, booking.businessId, booking.id],
  );
  return {
    booking,
    cleaner: mapCleaner(cleaner.rows[0]),
    businessHours: businessHours.rows.map(mapDay),
    cleanerHours: cleanerHours.rows.map(mapDay),
    unavailability: unavailability.rows.map(mapPeriod),
    activeJobs: activeJobs.rows.map(mapPeriod),
  };
}

function isOverlapViolation(error: unknown) {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string };
  return code === "23P01" && constraint === "bookings_cleaner_no_overlap";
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

  async listBookingsForBusiness(businessId: string, filter: OwnerBookingsQuery) {
    const startsAt = "COALESCE(b.scheduled_start_at, b.requested_start_at)";
    const localDate = `(${startsAt} AT TIME ZONE biz.timezone)::date`;
    const result = await getPool().query(
      `${selectBookings("bookings")}
       WHERE b.business_id = $1
         AND ($2::text IS NULL OR b.status = $2::text)
         AND ($3::date IS NULL OR ${localDate} >= $3::date)
         AND ($4::date IS NULL OR ${localDate} <= $4::date)
       ORDER BY ${startsAt}, b.id`,
      [businessId, filter.status ?? null, filter.from ?? null, filter.to ?? null],
    );
    return result.rows.map(mapBooking);
  }

  async countBookings(businessId: string) {
    const result = await getPool().query(
      `SELECT
         COUNT(*) FILTER (WHERE b.status = 'pending') AS pending,
         COUNT(*) FILTER (WHERE b.status = 'confirmed') AS confirmed,
         COUNT(*) FILTER (WHERE b.status = 'in_progress') AS in_progress,
         COUNT(*) FILTER (WHERE b.status = 'completed') AS completed,
         COUNT(*) FILTER (WHERE b.status = 'confirmed' AND EXISTS (
           SELECT 1 FROM cancellation_requests cr
           WHERE cr.booking_id = b.id AND cr.status = 'pending'
         )) AS cancellation_requests
       FROM bookings b
       WHERE b.business_id = $1`,
      [businessId],
    );
    const row = result.rows[0];
    return {
      pending: Number(row.pending),
      confirmed: Number(row.confirmed),
      inProgress: Number(row.in_progress),
      completed: Number(row.completed),
      cancellationRequests: Number(row.cancellation_requests),
    };
  }

  async findBookingForBusiness(bookingId: string, businessId: string) {
    const result = await getPool().query(
      `${selectBookings("bookings")} WHERE b.id = $1 AND b.business_id = $2`,
      [bookingId, businessId],
    );
    return result.rows[0] ? mapBooking(result.rows[0]) : null;
  }

  async listStatusHistory(
    bookingId: string,
    businessId: string,
  ): Promise<BookingHistoryEntry[]> {
    const result = await getPool().query(
      `SELECT from_status, to_status, changed_by_role, note, created_at
       FROM booking_status_history
       WHERE booking_id = $1 AND business_id = $2
       ORDER BY created_at`,
      [bookingId, businessId],
    );
    return result.rows.map((row) => ({
      fromStatus: (row.from_status as BookingStatus | null) ?? null,
      toStatus: row.to_status as BookingStatus,
      changedByRole: String(row.changed_by_role),
      note: (row.note as string | null) ?? null,
      createdAt: toIso(row.created_at),
    }));
  }

  async approveBooking(
    input: {
      businessId: string;
      bookingId: string;
      cleanerId: string;
      changedByUserId: string;
    },
    plan: (context: ApprovalContext) => {
      scheduledStartAt: string;
      scheduledEndAt: string;
      guestAccessExpiresAt: string;
    },
  ) {
    try {
      return await inTransaction(async (client) => {
        const booking = await lockBooking(client, input.bookingId, {
          businessId: input.businessId,
        });
        if (!booking) {
          return null;
        }
        const schedule = plan(
          await readApprovalContext(client, booking, input.cleanerId),
        );
        await client.query(
          `UPDATE bookings
           SET status = 'confirmed', assigned_cleaner_id = $3,
               scheduled_start_at = $4, scheduled_end_at = $5
           WHERE id = $1 AND business_id = $2`,
          [
            booking.id,
            input.businessId,
            input.cleanerId,
            schedule.scheduledStartAt,
            schedule.scheduledEndAt,
          ],
        );
        await client.query(
          `UPDATE guest_booking_access SET expires_at = GREATEST(expires_at, $2)
           WHERE booking_id = $1`,
          [booking.id, schedule.guestAccessExpiresAt],
        );
        await addHistory(
          client,
          booking,
          "confirmed",
          { userId: input.changedByUserId, role: "owner" },
          null,
        );
        return readBooking(client, booking.id);
      });
    } catch (error) {
      // The lock already prevents this. The constraint covers writes outside this code.
      if (isOverlapViolation(error)) {
        throw scheduleConflict("This cleaner already has a job at that time.");
      }
      throw error;
    }
  }

  async closeBookingForBusiness(
    input: {
      businessId: string;
      bookingId: string;
      to: "rejected" | "cancelled";
      reason: string | null;
      changedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ) {
    return inTransaction(async (client) => {
      const booking = await lockBooking(client, input.bookingId, {
        businessId: input.businessId,
      });
      if (!booking) {
        return null;
      }
      check(booking);
      if (input.to === "rejected") {
        await client.query(
          `UPDATE bookings SET status = 'rejected', rejection_reason = $3
           WHERE id = $1 AND business_id = $2`,
          [booking.id, input.businessId, input.reason],
        );
      } else {
        // An approved request is recorded as the customer's cancellation.
        const approved = await client.query(
          `UPDATE cancellation_requests
           SET status = 'approved', decision_reason = $2,
               decided_by_user_id = $3, decided_at = NOW()
           WHERE booking_id = $1 AND status = 'pending'`,
          [booking.id, input.reason, input.changedByUserId],
        );
        await client.query(
          `UPDATE bookings
           SET status = 'cancelled', cancelled_at = NOW(),
               cancelled_by_role = CASE
                 WHEN NOT $3::boolean THEN 'owner'
                 WHEN EXISTS (
                   SELECT 1 FROM customers cu
                   WHERE cu.id = bookings.customer_id AND cu.auth_user_id IS NOT NULL
                 ) THEN 'customer'
                 ELSE 'guest'
               END
           WHERE id = $1 AND business_id = $2`,
          [booking.id, input.businessId, Boolean(approved.rowCount)],
        );
      }
      await addHistory(
        client,
        booking,
        input.to,
        { userId: input.changedByUserId, role: "owner" },
        input.reason,
      );
      return readBooking(client, booking.id);
    });
  }

  async createCancellationRequest(
    input: { bookingId: string; customerId: string; reason: string | null },
    check: (booking: BookingRecord) => void,
  ) {
    return inTransaction(async (client) => {
      const booking = await lockBooking(client, input.bookingId, {
        customerId: input.customerId,
      });
      if (!booking) {
        return null;
      }
      check(booking);
      await client.query(
        `INSERT INTO cancellation_requests
           (booking_id, requested_by_customer_id, status, reason)
         VALUES ($1, $2, 'pending', $3)`,
        [booking.id, input.customerId, input.reason],
      );
      return readBooking(client, booking.id);
    });
  }

  async rejectCancellationRequest(
    input: {
      businessId: string;
      bookingId: string;
      reason: string | null;
      decidedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ) {
    return inTransaction(async (client) => {
      const booking = await lockBooking(client, input.bookingId, {
        businessId: input.businessId,
      });
      if (!booking) {
        return null;
      }
      check(booking);
      await client.query(
        `UPDATE cancellation_requests
         SET status = 'rejected', decision_reason = $2,
             decided_by_user_id = $3, decided_at = NOW()
         WHERE booking_id = $1 AND status = 'pending'`,
        [booking.id, input.reason, input.decidedByUserId],
      );
      return readBooking(client, booking.id);
    });
  }

  async listBookingsForCleaner(scope: CleanerJobScope) {
    const result = await getPool().query(
      `${selectBookings("bookings")}
       WHERE b.assigned_cleaner_id = $1 AND b.business_id = $2
       ORDER BY b.scheduled_start_at, b.id`,
      [scope.cleanerId, scope.businessId],
    );
    return result.rows.map(mapBooking);
  }

  async findBookingForCleaner(bookingId: string, scope: CleanerJobScope) {
    const result = await getPool().query(
      `${selectBookings("bookings")}
       WHERE b.id = $1 AND b.assigned_cleaner_id = $2 AND b.business_id = $3`,
      [bookingId, scope.cleanerId, scope.businessId],
    );
    return result.rows[0] ? mapBooking(result.rows[0]) : null;
  }

  async progressBookingForCleaner(
    input: CleanerJobScope & {
      bookingId: string;
      userId: string;
      to: "in_progress" | "completed";
    },
    check: (booking: BookingRecord) => void,
  ) {
    return inTransaction(async (client) => {
      const booking = await lockBooking(client, input.bookingId, {
        businessId: input.businessId,
        cleanerId: input.cleanerId,
      });
      if (!booking) {
        return null;
      }
      check(booking);
      await client.query(`UPDATE bookings SET status = $2 WHERE id = $1`, [
        booking.id,
        input.to,
      ]);
      await addHistory(
        client,
        booking,
        input.to,
        { userId: input.userId, role: "cleaner" },
        null,
      );
      return readBooking(client, booking.id);
    });
  }

  async recordPayment(
    input: {
      businessId: string;
      bookingId: string;
      status: "paid" | "unpaid";
      method: PaymentMethod | null;
      paidAt: string | null;
      recordedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ) {
    return inTransaction(async (client) => {
      const booking = await lockBooking(client, input.bookingId, {
        businessId: input.businessId,
      });
      if (!booking) {
        return null;
      }
      check(booking);
      await client.query(
        `INSERT INTO payments (
           business_id, booking_id, amount_minor, currency,
           status, method, paid_at, recorded_by_user_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (booking_id) DO UPDATE
         SET amount_minor = EXCLUDED.amount_minor, currency = EXCLUDED.currency,
             status = EXCLUDED.status, method = EXCLUDED.method,
             paid_at = EXCLUDED.paid_at,
             recorded_by_user_id = EXCLUDED.recorded_by_user_id`,
        [
          booking.businessId,
          booking.id,
          booking.priceMinorSnapshot,
          booking.currencySnapshot,
          input.status,
          input.method,
          input.paidAt,
          input.recordedByUserId,
        ],
      );
      return readBooking(client, booking.id);
    });
  }

  async sumPaidPayments(businessId: string) {
    const result = await getPool().query(
      `SELECT currency, SUM(amount_minor) AS amount_minor, COUNT(*) AS count
       FROM payments
       WHERE business_id = $1 AND status = 'paid'
       GROUP BY currency
       ORDER BY currency`,
      [businessId],
    );
    return result.rows.map((row) => ({
      currency: String(row.currency),
      amountMinor: Number(row.amount_minor),
      count: Number(row.count),
    }));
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
