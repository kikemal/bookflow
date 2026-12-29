-- BookFlow initial schema.
-- Apply this in the Supabase SQL editor or with `npm run migrate -w @bookflow/api`.
-- The Express API uses server-side credentials and must still enforce tenant scope in every query.
-- RLS is enabled as defense in depth. The service-role key bypasses RLS.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NULL,
  phone TEXT NOT NULL,
  email TEXT NULL,
  address TEXT NULL,
  timezone TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT businesses_currency_iso CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT businesses_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

CREATE TABLE business_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  weekday SMALLINT NOT NULL,
  opens_at TIME NOT NULL,
  closes_at TIME NOT NULL,
  is_closed BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT business_hours_weekday CHECK (weekday BETWEEN 0 AND 6),
  CONSTRAINT business_hours_unique_day UNIQUE (business_id, weekday),
  CONSTRAINT business_hours_open_before_close CHECK (is_closed OR opens_at < closes_at)
);

CREATE TABLE services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NULL,
  price_minor BIGINT NOT NULL CHECK (price_minor >= 0),
  currency CHAR(3) NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT services_currency_iso CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT services_id_business_unique UNIQUE (id, business_id)
);

CREATE TABLE cleaners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id UUID NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cleaners_id_business_unique UNIQUE (id, business_id)
);

CREATE UNIQUE INDEX cleaners_business_user_unique
  ON cleaners (business_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE TABLE cleaner_working_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cleaner_id UUID NOT NULL REFERENCES cleaners(id) ON DELETE CASCADE,
  weekday SMALLINT NOT NULL,
  starts_at TIME NOT NULL,
  ends_at TIME NOT NULL,
  is_working BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT cleaner_working_hours_weekday CHECK (weekday BETWEEN 0 AND 6),
  CONSTRAINT cleaner_working_hours_unique_day UNIQUE (cleaner_id, weekday),
  CONSTRAINT cleaner_working_hours_start_before_end CHECK (is_working = false OR starts_at < ends_at)
);

CREATE TABLE cleaner_unavailability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  cleaner_id UUID NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cleaner_unavailability_range CHECK (ends_at > starts_at),
  CONSTRAINT cleaner_unavailability_same_business
    FOREIGN KEY (cleaner_id, business_id) REFERENCES cleaners(id, business_id) ON DELETE CASCADE
);

CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NULL,
  phone TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_id UUID NULL,
  customer_id UUID NOT NULL REFERENCES customers(id),
  assigned_cleaner_id UUID NULL,
  status TEXT NOT NULL,
  requested_start_at TIMESTAMPTZ NOT NULL,
  scheduled_start_at TIMESTAMPTZ NULL,
  scheduled_end_at TIMESTAMPTZ NULL,
  service_name_snapshot TEXT NOT NULL,
  price_minor_snapshot BIGINT NOT NULL CHECK (price_minor_snapshot >= 0),
  currency_snapshot CHAR(3) NOT NULL,
  duration_minutes_snapshot INTEGER NOT NULL CHECK (duration_minutes_snapshot > 0),
  address_snapshot TEXT NOT NULL,
  instructions TEXT NULL,
  customer_name_snapshot TEXT NOT NULL,
  customer_phone_snapshot TEXT NOT NULL,
  customer_email_snapshot TEXT NULL,
  rejection_reason TEXT NULL,
  cancelled_by_role TEXT NULL,
  cancelled_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bookings_status_check CHECK (
    status IN ('pending', 'confirmed', 'rejected', 'in_progress', 'completed', 'cancelled')
  ),
  CONSTRAINT bookings_currency_iso CHECK (currency_snapshot ~ '^[A-Z]{3}$'),
  CONSTRAINT bookings_service_same_business
    FOREIGN KEY (service_id, business_id) REFERENCES services(id, business_id),
  CONSTRAINT bookings_cleaner_same_business
    FOREIGN KEY (assigned_cleaner_id, business_id) REFERENCES cleaners(id, business_id),
  CONSTRAINT bookings_id_business_unique UNIQUE (id, business_id)
);

CREATE TABLE cancellation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  requested_by_customer_id UUID NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL,
  reason TEXT NULL,
  decision_reason TEXT NULL,
  decided_by_user_id UUID NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ NULL,
  CONSTRAINT cancellation_requests_status_check CHECK (status IN ('pending', 'approved', 'rejected'))
);

CREATE UNIQUE INDEX cancellation_requests_one_open_per_booking
  ON cancellation_requests (booking_id)
  WHERE status = 'pending';

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL UNIQUE,
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL,
  method TEXT NULL,
  paid_at TIMESTAMPTZ NULL,
  recorded_by_user_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payments_status_check CHECK (status IN ('unpaid', 'paid')),
  CONSTRAINT payments_method_check CHECK (
    method IS NULL OR method IN ('cash', 'bank_transfer', 'other')
  ),
  CONSTRAINT payments_currency_iso CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT payments_booking_same_business
    FOREIGN KEY (booking_id, business_id) REFERENCES bookings(id, business_id) ON DELETE CASCADE
);

CREATE TABLE booking_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL,
  from_status TEXT NULL,
  to_status TEXT NOT NULL,
  changed_by_user_id UUID NULL,
  changed_by_role TEXT NOT NULL,
  note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT booking_status_history_booking_same_business
    FOREIGN KEY (booking_id, business_id) REFERENCES bookings(id, business_id) ON DELETE CASCADE
);

CREATE TABLE guest_booking_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE bookings
  ADD CONSTRAINT bookings_cleaner_no_overlap
  EXCLUDE USING gist (
    assigned_cleaner_id WITH =,
    tstzrange(scheduled_start_at, scheduled_end_at, '[)') WITH &&
  )
  WHERE (
    assigned_cleaner_id IS NOT NULL
    AND scheduled_start_at IS NOT NULL
    AND scheduled_end_at IS NOT NULL
    AND status IN ('confirmed', 'in_progress')
  );

CREATE INDEX services_business_active_idx ON services (business_id, is_active);
CREATE INDEX cleaners_business_active_idx ON cleaners (business_id, is_active);
CREATE INDEX bookings_business_status_requested_idx
  ON bookings (business_id, status, requested_start_at);
CREATE INDEX bookings_cleaner_schedule_idx
  ON bookings (assigned_cleaner_id, scheduled_start_at, scheduled_end_at);
CREATE INDEX bookings_customer_created_idx ON bookings (customer_id, created_at DESC);
CREATE INDEX payments_business_status_paid_idx ON payments (business_id, status, paid_at);
CREATE INDEX business_hours_business_id_idx ON business_hours (business_id);
CREATE INDEX cleaner_working_hours_cleaner_id_idx ON cleaner_working_hours (cleaner_id);
CREATE INDEX cleaner_unavailability_cleaner_id_idx ON cleaner_unavailability (cleaner_id);
CREATE INDEX cleaner_unavailability_business_id_idx ON cleaner_unavailability (business_id);
CREATE INDEX cancellation_requests_booking_id_idx ON cancellation_requests (booking_id);
CREATE INDEX booking_status_history_booking_id_idx ON booking_status_history (booking_id);
CREATE INDEX guest_booking_access_booking_id_idx ON guest_booking_access (booking_id);

CREATE TRIGGER businesses_set_updated_at
  BEFORE UPDATE ON businesses
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER services_set_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER cleaners_set_updated_at
  BEFORE UPDATE ON cleaners
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER customers_set_updated_at
  BEFORE UPDATE ON customers
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER bookings_set_updated_at
  BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER payments_set_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();

ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleaners ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleaner_working_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleaner_unavailability ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE cancellation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE guest_booking_access ENABLE ROW LEVEL SECURITY;
