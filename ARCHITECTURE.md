# BookFlow — Application Architecture

## 1. Architecture decision

Use a simple two-application structure in one repository:

- `apps/web`: Next.js + React + TypeScript + Tailwind frontend.
- `apps/api`: Express + TypeScript REST API.
- Supabase Auth and PostgreSQL provide identity and database hosting.

This is a modular monolith, not microservices. Keep deployment and development simple.

## 2. System overview

```mermaid
flowchart TD
  C[Customer / Owner / Cleaner] --> WEB[Next.js Web App]
  WEB -->|Supabase Auth sign-in| AUTH[Supabase Auth]
  WEB -->|Bearer access token| API[Express REST API]
  API -->|Verify JWT| AUTH
  API --> SVC[Business Services]
  SVC --> DB[(Supabase PostgreSQL)]
  SVC --> MAIL[Optional email provider later]
```

## 3. Frontend responsibilities

- Public business and service pages.
- Customer booking form and booking status views.
- Owner service, cleaner, and booking management.
- Cleaner assigned-job view.
- Authentication UI and session handling.
- Client-side form validation for usability, backed by server validation.
- Loading, empty, success, error, and disabled states.
- Responsive and accessible components.

The frontend may use the Supabase client for authentication. It should call protected business APIs through Express with the current access token. Do not place the service-role key in browser code.

## 4. Backend responsibilities

- Verify Supabase JWTs.
- Resolve user role and tenant/business membership.
- Enforce authorization and tenant scope.
- Validate all request bodies and route parameters.
- Implement booking lifecycle and cancellation rules.
- Implement schedule validation and concurrency-safe cleaner assignment.
- Derive prices/durations from database records and create snapshots.
- Record offline payments and status history.
- Provide typed, consistent API responses.
- Log request metadata without sensitive customer data.

## 5. Suggested backend modules

```text
apps/api/src/
  app.ts
  server.ts
  config/
  middleware/
    authenticate.ts
    authorize.ts
    request-id.ts
    error-handler.ts
  modules/
    businesses/
    services/
    cleaners/
    customers/
    bookings/
    payments/
    dashboard/
  db/
  utils/
  tests/
```

Use routes → controllers → services → repositories. Keep business rules in services, not Express route handlers.

## 6. Suggested frontend modules

```text
apps/web/
  app/
    (public)/
    (auth)/
    customer/
    owner/
    cleaner/
  components/
  features/
    booking/
    services/
    cleaners/
    payments/
  lib/
    api-client.ts
    supabase/
    validation/
  types/
```

Adapt this layout to the Next.js version and routing conventions actually installed.

## 7. Authentication and tenant security

- Supabase Auth authenticates users.
- Express validates bearer tokens using a trusted server-side verification method.
- The backend resolves the user's role and business membership from trusted records.
- Never accept role, owner ID, or business ID as authoritative from the browser.
- Every owner query filters by the business resolved from the authenticated user.
- Every cleaner query filters by the cleaner identity mapped to the authenticated user.
- Every customer query filters by the authenticated customer identity.
- Guest access uses high-entropy, expiring, hashed tokens with limited scope.
- If backend database access uses Supabase service-role credentials, RLS is bypassed. Therefore the API must enforce tenant authorization in every query/service and test it. Never expose service-role credentials to the browser.
- If using user-scoped database access with RLS, write and test explicit policies.

## 8. Booking concurrency

Checking availability only in the UI is insufficient.

Approval should:
1. Begin a database transaction.
2. Lock or otherwise serialize the relevant cleaner/time-range reservation decision.
3. Re-read cleaner, business hours, unavailability, and overlapping active bookings.
4. Reject with a conflict if any overlap exists.
5. Assign cleaner and change status to confirmed.
6. Write status history.
7. Commit.

Use PostgreSQL exclusion constraints where practical for overlapping time ranges. If not used, implement a transaction-safe locking strategy and test concurrent requests. Document the chosen strategy.

**Chosen strategy:** both. Approval locks the booking row, then the cleaner row (`SELECT ... FOR UPDATE`), and re-reads hours, unavailability, and active jobs before confirming. Approvals for one cleaner therefore run one at a time. The `bookings_cleaner_no_overlap` exclusion constraint is the final guard and also returns `409 SCHEDULE_CONFLICT`. Every other status change locks the booking row first. `apps/api/tests/booking-postgres.test.ts` tests concurrent approvals against a real Postgres.

## 9. Money and time

- Money is integer minor units + ISO currency code.
- One currency per business for MVP.
- Store timestamps as UTC `TIMESTAMPTZ`.
- Store business timezone as IANA timezone.
- Render dates/times in the business timezone for owner/cleaner screens and an appropriate local display for customers.
- Never compare local date-time strings as if they were UTC timestamps.

## 10. Testing layers

- Unit: booking transitions, price snapshot, duration calculation, cancellation rules.
- Integration: API auth, tenant boundaries, services, bookings, payments.
- Concurrency: two simultaneous approvals for overlapping jobs.
- End-to-end: guest booking → owner approval/assignment → cleaner completion → owner payment record.
- Manual accessibility: keyboard navigation, labels, screen-reader semantics, responsive layout.

## 11. Deployment

- Web frontend: Vercel.
- Express API: Node-compatible host.
- Database/auth: Supabase.
- Configure separate development and production environment variables.
- Add health checks, structured logs, and error monitoring.
- Keep provider credentials in host secret management.
- No Docker/Kubernetes/microservices required for the MVP.
