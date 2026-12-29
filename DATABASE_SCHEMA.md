# BookFlow — Database Schema and ERD

**Database:** PostgreSQL (Supabase-hosted). The initial migration lives in `supabase/migrations/20261228120000_init.sql`.

## 1. Design rules

- Use UUID primary keys.
- Store money as integer minor units (e.g. cents/centimes) plus ISO currency code; never use floating-point for money.
- Store timestamps as `TIMESTAMPTZ` in UTC.
- Store business timezone as an IANA name (e.g. `Africa/Addis_Ababa`).
- Every tenant-owned row carries `business_id` where practical.
- Every query must enforce tenant scope.
- Use database constraints for invariants that can be expressed safely in SQL.
- Do not trust a `business_id`, `owner_id`, `cleaner_id`, or `customer_id` supplied by the browser.

## 2. Tables

### `businesses`
- `id UUID PK`
- `owner_user_id UUID NOT NULL` — Supabase Auth user ID; unique for MVP (one business per owner).
- `name TEXT NOT NULL`
- `slug TEXT NOT NULL UNIQUE`
- `description TEXT NULL`
- `phone TEXT NOT NULL`
- `email TEXT NULL`
- `address TEXT NULL`
- `timezone TEXT NOT NULL` — IANA timezone.
- `currency CHAR(3) NOT NULL` — ISO 4217.
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL`

### `business_hours`
- `id UUID PK`
- `business_id UUID NOT NULL FK businesses`
- `weekday SMALLINT NOT NULL` — 0–6, documented convention.
- `opens_at TIME NOT NULL`
- `closes_at TIME NOT NULL`
- `is_closed BOOLEAN NOT NULL DEFAULT false`
- Unique `(business_id, weekday)`.
- Validate opening/closing times and overnight policy in service logic.

### `services`
- `id UUID PK`
- `business_id UUID NOT NULL FK businesses`
- `name TEXT NOT NULL`
- `description TEXT NULL`
- `price_minor BIGINT NOT NULL CHECK (price_minor >= 0)`
- `currency CHAR(3) NOT NULL`
- `duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0)`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL`

### `cleaners`
- `id UUID PK`
- `business_id UUID NOT NULL FK businesses`
- `user_id UUID NULL` — linked auth identity if cleaner login is enabled.
- `full_name TEXT NOT NULL`
- `phone TEXT NOT NULL`
- `email TEXT NULL`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL`
- Unique `(business_id, user_id)` where `user_id` is not null.

### `cleaner_working_hours`
- `id UUID PK`
- `cleaner_id UUID NOT NULL FK cleaners`
- `weekday SMALLINT NOT NULL`
- `starts_at TIME NOT NULL`
- `ends_at TIME NOT NULL`
- `is_working BOOLEAN NOT NULL DEFAULT true`
- Unique `(cleaner_id, weekday)`.

### `cleaner_unavailability`
- `id UUID PK`
- `business_id UUID NOT NULL FK businesses`
- `cleaner_id UUID NOT NULL FK cleaners`
- `starts_at TIMESTAMPTZ NOT NULL`
- `ends_at TIMESTAMPTZ NOT NULL`
- `reason TEXT NULL`
- `created_at TIMESTAMPTZ NOT NULL`
- Check `ends_at > starts_at`.

### `customers`
- `id UUID PK`
- `auth_user_id UUID NULL UNIQUE` — nullable for guest customer.
- `full_name TEXT NOT NULL`
- `email TEXT NULL`
- `phone TEXT NOT NULL`
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL`

### `bookings`
- `id UUID PK`
- `business_id UUID NOT NULL FK businesses`
- `service_id UUID NULL FK services` — nullable to preserve booking if service is later deleted; prefer soft-deactivation.
- `customer_id UUID NOT NULL FK customers`
- `assigned_cleaner_id UUID NULL FK cleaners`
- `status TEXT NOT NULL` — constrained to approved enum values.
- `requested_start_at TIMESTAMPTZ NOT NULL`
- `scheduled_start_at TIMESTAMPTZ NULL`
- `scheduled_end_at TIMESTAMPTZ NULL`
- `service_name_snapshot TEXT NOT NULL`
- `price_minor_snapshot BIGINT NOT NULL CHECK (price_minor_snapshot >= 0)`
- `currency_snapshot CHAR(3) NOT NULL`
- `duration_minutes_snapshot INTEGER NOT NULL CHECK (duration_minutes_snapshot > 0)`
- `address_snapshot TEXT NOT NULL`
- `instructions TEXT NULL`
- `customer_name_snapshot TEXT NOT NULL`
- `customer_phone_snapshot TEXT NOT NULL`
- `customer_email_snapshot TEXT NULL`
- `rejection_reason TEXT NULL`
- `cancelled_by_role TEXT NULL`
- `cancelled_at TIMESTAMPTZ NULL`
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL`

For a pending booking, `requested_start_at` is the customer's preferred time. On approval, set `scheduled_start_at` and `scheduled_end_at` to the confirmed appointment time. In the simplest MVP, owner may confirm the requested time or adjust it after communicating with the customer; if adjusted, record the final scheduled time.

### `cancellation_requests`
- `id UUID PK`
- `booking_id UUID NOT NULL FK bookings`
- `requested_by_customer_id UUID NOT NULL FK customers`
- `status TEXT NOT NULL` — `pending`, `approved`, `rejected`.
- `reason TEXT NULL`
- `decision_reason TEXT NULL`
- `decided_by_user_id UUID NULL`
- `requested_at TIMESTAMPTZ NOT NULL`
- `decided_at TIMESTAMPTZ NULL`
- Enforce at most one open pending cancellation request per booking.

### `payments`
- `id UUID PK`
- `business_id UUID NOT NULL FK businesses`
- `booking_id UUID NOT NULL FK bookings`
- `amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0)`
- `currency CHAR(3) NOT NULL`
- `status TEXT NOT NULL` — MVP `unpaid` or `paid`.
- `method TEXT NULL` — cash, bank_transfer, other.
- `paid_at TIMESTAMPTZ NULL`
- `recorded_by_user_id UUID NOT NULL`
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL`

For MVP, use one payment record per booking and disallow partial payments. If partial payments are later supported, migrate to a payment-transactions model.

### `booking_status_history`
- `id UUID PK`
- `business_id UUID NOT NULL FK businesses`
- `booking_id UUID NOT NULL FK bookings`
- `from_status TEXT NULL`
- `to_status TEXT NOT NULL`
- `changed_by_user_id UUID NULL`
- `changed_by_role TEXT NOT NULL`
- `note TEXT NULL`
- `created_at TIMESTAMPTZ NOT NULL`

### `guest_booking_access` (recommended for secure guest access)
- `id UUID PK`
- `booking_id UUID NOT NULL FK bookings`
- `token_hash TEXT NOT NULL UNIQUE`
- `expires_at TIMESTAMPTZ NOT NULL`
- `revoked_at TIMESTAMPTZ NULL`
- `created_at TIMESTAMPTZ NOT NULL`

Generate a high-entropy random token server-side, show/send it once, store only a cryptographic hash. Never store the raw token.

## 3. ERD

```mermaid
erDiagram
    BUSINESSES ||--|| BUSINESS_HOURS : defines
    BUSINESSES ||--o{ SERVICES : offers
    BUSINESSES ||--o{ CLEANERS : employs
    CLEANERS ||--o{ CLEANER_WORKING_HOURS : has
    CLEANERS ||--o{ CLEANER_UNAVAILABILITY : records
    BUSINESSES ||--o{ BOOKINGS : receives
    CUSTOMERS ||--o{ BOOKINGS : creates
    SERVICES ||--o{ BOOKINGS : snapshots
    CLEANERS o|--o{ BOOKINGS : assigned
    BOOKINGS ||--o| PAYMENTS : has
    BOOKINGS ||--o{ CANCELLATION_REQUESTS : receives
    BOOKINGS ||--o{ BOOKING_STATUS_HISTORY : records
    BOOKINGS ||--o| GUEST_BOOKING_ACCESS : guest_access

    BUSINESSES {
      uuid id PK
      uuid owner_user_id
      text name
      text slug
      text timezone
      char currency
    }
    SERVICES {
      uuid id PK
      uuid business_id FK
      text name
      bigint price_minor
      char currency
      int duration_minutes
      boolean is_active
    }
    CLEANERS {
      uuid id PK
      uuid business_id FK
      uuid user_id
      text full_name
      boolean is_active
    }
    CUSTOMERS {
      uuid id PK
      uuid auth_user_id
      text full_name
      text phone
    }
    BOOKINGS {
      uuid id PK
      uuid business_id FK
      uuid service_id FK
      uuid customer_id FK
      uuid assigned_cleaner_id FK
      text status
      timestamptz requested_start_at
      timestamptz scheduled_start_at
      timestamptz scheduled_end_at
      bigint price_minor_snapshot
      int duration_minutes_snapshot
    }
    PAYMENTS {
      uuid id PK
      uuid business_id FK
      uuid booking_id FK
      bigint amount_minor
      text status
      text method
    }
    CANCELLATION_REQUESTS {
      uuid id PK
      uuid booking_id FK
      text status
      timestamptz requested_at
    }
    BOOKING_STATUS_HISTORY {
      uuid id PK
      uuid booking_id FK
      text from_status
      text to_status
    }
```

## 4. Critical database rules and indexes

- Index `services(business_id, is_active)`.
- Index `cleaners(business_id, is_active)`.
- Index `bookings(business_id, status, requested_start_at)`.
- Index `bookings(assigned_cleaner_id, scheduled_start_at, scheduled_end_at)`.
- Index `bookings(customer_id, created_at DESC)`.
- Index `payments(business_id, status, paid_at)`.
- Index all foreign-key columns used in joins and authorization checks.
- Ensure assigned cleaner and booking belong to the same business.
- Ensure service and booking belong to the same business.
- Ensure payment business matches booking business.
- Use a transaction and a concurrency-safe conflict strategy when approving/assigning bookings. Consider a PostgreSQL exclusion constraint on a `tstzrange` for confirmed/in-progress appointments, with a partial predicate, if the schema design supports it. Otherwise use transaction-level locking plus conflict recheck.
- RLS policies must be tested. If Express uses Supabase service-role credentials, RLS is bypassed; enforce authorization in server code and never send service-role credentials to the client.
