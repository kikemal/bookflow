# BookFlow — REST API Specification

**Base path:** `/api/v1`  
**Backend:** Express + TypeScript  
**Authentication:** Supabase Auth access token, verified by Express middleware. Guest booking access uses a high-entropy token flow.

All routes must validate input server-side. The frontend must never be trusted to supply authoritative owner, business, role, price, duration, payment state, or booking status.

## 1. Conventions

Success responses use JSON. Errors use a consistent structure:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the submitted information.",
    "details": [],
    "requestId": "uuid"
  }
}
```

Do not expose stack traces, SQL errors, tokens, or secrets.

- Every response has an `x-request-id` header. A request may send its own (1 to 64 letters, digits, `.`, `_`, or `-`); any other value is replaced.
- Unexpected errors return `500 INTERNAL_ERROR` and are logged as one JSON line with the same request id. The log leaves out the query string, request body, and headers.
- Rate limits count by client IP. Behind a proxy this needs `TRUST_PROXY_HOPS`.

## 2. Public routes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/businesses` | Browse active businesses |
| GET | `/businesses/:slug` | Business public profile |
| GET | `/businesses/:slug/services` | Active services for a business |
| POST | `/bookings` | Create guest or signed-in customer booking |
| POST | `/guest-bookings/access` | Exchange guest access token for limited booking access |
| POST | `/guest-bookings/cancel` | Cancel the pending booking linked to a guest access token |
| POST | `/guest-bookings/cancellation-requests` | Request cancellation of the confirmed booking linked to a guest access token |

### Create booking — `POST /bookings`

Request:
```json
{
  "businessSlug": "sparkle-clean",
  "serviceId": "uuid",
  "preferredStartAt": "2027-01-15T08:00:00+03:00",
  "customer": {
    "fullName": "Example Customer",
    "phone": "+251...",
    "email": "optional@example.com"
  },
  "serviceAddress": "Customer-provided address",
  "instructions": "Optional access notes"
}
```

Server behavior:
- Resolve business and active service.
- Derive price, currency, service name, and duration from the database.
- Validate required fields and allowed booking window.
- Convert submitted local/offset timestamp to UTC.
- Create customer identity or associate authenticated customer.
- Store a pending booking and immutable snapshots.
- Do not assign cleaner at creation.
- For guest booking, issue a high-entropy access token and store only its hash.

Response `201`:
```json
{
  "booking": {
    "id": "uuid",
    "status": "pending",
    "serviceName": "Home cleaning",
    "preferredStartAt": "2027-01-15T05:00:00.000Z",
    "priceMinor": 120000,
    "currency": "ETB"
  },
  "guestAccessToken": "returned-once-for-guest-only"
}
```
The example currency is illustrative only; actual currency is configured per business. Do not expose the raw guest token in logs.

Contract details:
- `preferredStartAt` must be ISO 8601 with `Z` or an explicit offset, between 2 hours and 60 days ahead. Out-of-range values return `422 BOOKING_WINDOW_INVALID`.
- Invalid bodies return `422 VALIDATION_ERROR` with `details: [{ path, message }]`.
- Omit `Authorization` for a guest booking. An invalid header returns `401`.
- An inactive service, or one from another business, returns `404 SERVICE_NOT_BOOKABLE`.
- Every customer-facing `booking` also includes `canCancel`, `canRequestCancellation`, `scheduledStartAt`, `scheduledEndAt`, `rejectionReason`, `cancellationReason`, `cancellationRequest`, `businessName`, `timezone`, `preferredEndAt`, `durationMinutes`, `address`, `instructions`, `customerName`, and `createdAt`.
- `POST /bookings` allows 20 requests and the guest routes share 30 requests per IP per 15 minutes. Exceeding this returns `429 RATE_LIMITED`.

### Guest access — `POST /guest-bookings/access`, `/cancel`, and `/cancellation-requests`

All accept `{ "token": "..." }` and return `{ "booking": { ... } }`. A cancellation request also accepts `reason` and returns `201`; its rules match the customer route below. Unknown, expired, or revoked tokens return `404 BOOKING_NOT_FOUND`. Tokens expire 30 days after the appointment ends. Approving a later time extends them; an earlier time does not shorten them. The web app passes the token in the URL fragment (`/bookings/guest#token=...`) so it is not sent to the web server.

## 3. Customer routes

Require customer authentication unless explicitly using guest-token access.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/customer/bookings` | List signed-in customer's bookings |
| GET | `/customer/bookings/:bookingId` | Get own booking |
| POST | `/customer/bookings/:bookingId/cancel` | Cancel pending booking |
| POST | `/customer/bookings/:bookingId/cancellation-requests` | Request cancellation of confirmed booking |

Customer cancellation rules:
- Pending booking: may cancel directly.
- Confirmed booking: create cancellation request; do not immediately change booking status.
- Completed/rejected/cancelled booking: cancellation is not allowed.
- Confirm ownership on every request.
- Responses are `{ "bookings": [...] }` for the list and `{ "booking": { ... } }` otherwise. A user with no bookings gets an empty list.
- Another customer's booking returns `404 BOOKING_NOT_FOUND`. A malformed id returns `400`. Direct cancellation of a non-pending booking returns `409 BOOKING_NOT_CANCELLABLE`.
- A cancellation request accepts `{ "reason"? }` (up to 500 characters) and returns `201`. It returns `409 CANCELLATION_REQUEST_NOT_ALLOWED` unless the booking is confirmed, and `409 CANCELLATION_ALREADY_REQUESTED` while one is open. After a rejected request, the customer may ask again.
- `cancellationRequest` is the open or most recent request, or `null`: `{ "status", "reason", "decisionReason", "requestedAt", "decidedAt" }`.

## 4. Owner routes

Require authenticated owner role and derive business ID from verified server-side identity, not request body.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/owner/onboarding` | Create the signed-in user's business |
| GET | `/owner/business` | Get owner's business |
| PATCH | `/owner/business` | Update business profile |
| GET | `/owner/services` | List services |
| POST | `/owner/services` | Create service |
| PATCH | `/owner/services/:serviceId` | Update service |
| POST | `/owner/services/:serviceId/deactivate` | Deactivate service |
| GET | `/owner/cleaners` | List cleaners |
| POST | `/owner/cleaners` | Add cleaner |
| PATCH | `/owner/cleaners/:cleanerId` | Update cleaner |
| GET | `/owner/cleaners/:cleanerId` | Cleaner detail |
| POST | `/owner/cleaners/:cleanerId/deactivate` | Deactivate cleaner |
| GET, PUT | `/owner/business-hours` | Read or replace weekly opening hours |
| GET, PUT | `/owner/cleaners/:cleanerId/working-hours` | Read or replace weekly working hours |
| GET, POST | `/owner/cleaners/:cleanerId/unavailability` | List or add unavailable periods |
| DELETE | `/owner/cleaners/:cleanerId/unavailability/:unavailabilityId` | Remove an unavailable period |
| GET | `/owner/bookings` | List business bookings |
| GET | `/owner/bookings/:bookingId` | Booking detail |
| POST | `/owner/bookings/:bookingId/approve` | Approve and assign cleaner |
| POST | `/owner/bookings/:bookingId/reject` | Reject pending request |
| POST | `/owner/bookings/:bookingId/cancel` | Owner cancels booking |
| POST | `/owner/bookings/:bookingId/cancellation-decision` | Approve/reject cancellation request |
| POST | `/owner/bookings/:bookingId/payment` | Record offline payment |
| GET | `/owner/summary` | Basic operational/payment summary |

### Onboarding

`POST /owner/onboarding` needs a signed-in user but not the owner role, because it creates that role.

- Body: `{ "name", "slug", "phone", "email"?, "description"?, "address"?, "timezone"?, "currency"? }`. The defaults are `Africa/Addis_Ababa` and `ETB`. Any owner or business id in the body is ignored.
- `slug` uses lowercase letters, numbers, and single hyphens. `timezone` must be an IANA name; offsets such as `+03:00` are rejected. The same rules apply to `PATCH /owner/business`.
- Returns `201 { "business": { ... } }`.
- Returns `409 OWNER_ALREADY_HAS_BUSINESS`, `409 SLUG_TAKEN`, or `409 ACCOUNT_IS_CLEANER` when the account is linked to a cleaner.

### Cleaners

- Create body: `{ "fullName", "phone", "email"? }`. `PATCH` accepts any of these, and `email: null` clears the email.
- Responses use `{ "cleaner": { "id", "fullName", "phone", "email", "isActive", "hasLogin" } }`, or `{ "cleaners": [...] }` for the list.
- A cleaner from another business returns `404 CLEANER_NOT_FOUND`. A malformed id returns `400`.
- An email can belong to only one active cleaner per business (`409 CLEANER_EMAIL_TAKEN`).
- Changes to a deactivated cleaner return `409 CLEANER_INACTIVE`.
- Login mapping: on an authenticated request, a user with no owner or cleaner role is linked to the oldest active, unlinked cleaner with the same email. This happens only if Supabase has confirmed the email. Changing the email or deactivating the cleaner removes the link.

### Weekly hours

Both `PUT` routes replace the full week and require all seven days, with weekday `0` as Sunday:

```json
{
  "hours": [
    { "weekday": 0, "isOpen": false, "start": null, "end": null },
    { "weekday": 1, "isOpen": true, "start": "08:00", "end": "17:00" }
  ]
}
```

The example is shortened to two days. Times are 24-hour local times in the business timezone, and `start` must be before `end`. `GET` always returns seven days. Days that were never configured are closed.

### Unavailable periods

Create body: `{ "startsAt", "endsAt", "reason"? }`, using ISO 8601 times with an offset. `GET` returns `{ "unavailability": [...] }` with current and future periods only. `DELETE` returns `204`.

### Owner bookings

`GET /owner/bookings` returns `{ "bookings": [...] }`, soonest appointment first (the scheduled start, or the requested start until one is set). Optional filters are `?status=`, `?from=`, and `?to=`. The dates look like `2027-01-31`, are whole days in the business timezone, and include both ends. An invalid filter returns `422`. Each booking has the customer-facing fields except `canCancel` and `canRequestCancellation`, plus `customerPhone`, `customerEmail`, and `cleaner` (`{ "id", "fullName" }` or `null`).

`GET /owner/bookings/:bookingId` and every booking action below return `200 { "booking": { ... }, "history": [...] }`. History is oldest first: `{ "fromStatus", "toStatus", "changedByRole", "note", "createdAt" }`. An action the current status does not allow returns `409 INVALID_BOOKING_TRANSITION`. A booking from another business returns `404 BOOKING_NOT_FOUND`.

### Approve booking

`POST /owner/bookings/:bookingId/approve`

```json
{
  "cleanerId": "uuid",
  "scheduledStartAt": "2027-01-15T05:00:00.000Z"
}
```

Server must:
- Verify booking belongs to owner's business and is pending.
- Verify cleaner belongs to same business and is active.
- Validate business hours, cleaner working hours, unavailability, and booking duration.
- Derive end time from the booking's duration snapshot.
- Recheck overlap inside a transaction/concurrency-safe operation.
- Assign cleaner and set booking `confirmed`.
- Write status history.
- Return `409 SCHEDULE_CONFLICT` if the cleaner is no longer available.

Other errors: `404 CLEANER_NOT_FOUND`, `409 CLEANER_INACTIVE`, `422 SCHEDULE_IN_PAST`, `422 OUTSIDE_BUSINESS_HOURS`, and `422 OUTSIDE_CLEANER_HOURS`. Hours are checked in the business timezone. Days without configured hours are closed.

### Reject booking

`POST /owner/bookings/:bookingId/reject`

```json
{ "reason": "Optional explanation" }
```

Only pending bookings can be rejected. The reason is shown to the customer.

### Cancel booking

`POST /owner/bookings/:bookingId/cancel` accepts the same body and works for pending or confirmed bookings. An open cancellation request is closed as approved.

### Decide a cancellation request

`POST /owner/bookings/:bookingId/cancellation-decision`

```json
{ "decision": "approve", "reason": "Optional explanation" }
```

`approve` cancels the booking. `reject` closes the request and leaves the booking confirmed. Without an open request, this returns `409 NO_OPEN_CANCELLATION_REQUEST`.

### Record payment

`POST /owner/bookings/:bookingId/payment`

```json
{
  "status": "paid",
  "amountMinor": 120000,
  "method": "cash",
  "paidAt": "2027-01-15T08:30:00.000Z"
}
```

Validate amount and currency against booking snapshot/business policy. Do not accept payment gateway tokens. MVP supports offline recording only.

- Returns `200 { "booking", "history" }`. The owner's `booking.payment` is `null` or `{ "status", "amountMinor", "currency", "method", "paidAt" }`. Customers and cleaners do not see it.
- `amountMinor` must equal the booking price (`422 PAYMENT_AMOUNT_MISMATCH`). The currency comes from the booking.
- `method` is `cash`, `bank_transfer`, or `other`. `paidAt` defaults to now and cannot be in the future (`422 PAYMENT_DATE_IN_FUTURE`).
- Only confirmed, in-progress, and completed bookings can be marked as paid (`409 PAYMENT_NOT_ALLOWED`).
- `{ "status": "unpaid" }` undoes a recorded payment in any booking status, for example after a refund. Without one it returns `409 NO_PAYMENT_RECORDED`.
- Each booking has one payment record. Recording again replaces it.

### Summary

`GET /owner/summary` returns `{ "bookings": { "pending", "confirmed", "inProgress", "completed", "cancellationRequests" }, "paid": [{ "currency", "amountMinor", "count" }] }`.

- `bookings` holds counts. `cancellationRequests` counts confirmed bookings with a request waiting for the owner.
- `paid` has one entry per currency. Only recorded `paid` payments count, never booking prices.

## 5. Cleaner routes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/cleaner/jobs` | List current cleaner's assignments |
| GET | `/cleaner/jobs/:bookingId` | Assigned job detail |
| POST | `/cleaner/jobs/:bookingId/start` | Mark confirmed job in progress |
| POST | `/cleaner/jobs/:bookingId/complete` | Mark in-progress job completed |

The cleaner identity must map to the cleaner record on the server. A cleaner cannot access another cleaner's assignments.

- The list returns `{ "jobs": [...] }`, soonest first, in every status. The other routes return `{ "job": { ... } }`.
- A job has `id`, `status`, `businessName`, `timezone`, `serviceName`, `scheduledStartAt`, `scheduledEndAt`, `durationMinutes`, `customerName`, `address`, `instructions`, and `cancellationRequested`. It leaves out the customer's contact details, the price, and payment.
- A job that is not assigned to this cleaner returns `404 JOB_NOT_FOUND`. A malformed id returns `400`.
- An action the current status does not allow returns `409 INVALID_BOOKING_TRANSITION`.
- A job with an open cancellation request returns `409 CANCELLATION_PENDING` until the owner decides.

## 6. Health and operational routes

- `GET /health` — process liveness.
- Optional `GET /ready` — readiness check without leaking infrastructure secrets.

## 7. Status codes

- `200` success.
- `201` created.
- `400` malformed request.
- `401` unauthenticated.
- `403` unauthorized role/resource.
- `404` resource not found or intentionally concealed across tenants.
- `409` invalid state transition or schedule conflict.
- `413` payload too large.
- `422` semantic validation failure.
- `429` rate limited.
- `500` unexpected internal error.

## 8. Required middleware

- Request ID.
- JSON/body size limits.
- Supabase JWT verification.
- Role and business-scope authorization.
- Zod (or equivalent) request validation.
- Rate limiting for public booking and guest access endpoints.
- Central error handler.
- Structured logging with sensitive fields redacted.

## 9. API contract rule

Maintain an OpenAPI document as routes are implemented. Do not build the frontend against undocumented guessed payloads. If implementation changes a contract, update the OpenAPI spec and tests in the same task.
