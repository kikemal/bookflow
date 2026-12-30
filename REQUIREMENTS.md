# BookFlow — Requirements

**Status:** MVP defaults approved on 2026-12-28. Schema and product implementation may proceed in later phases using the locked decisions in section 12.

## 1. Roles and permissions

### Customer
- Browse public businesses and active services.
- Submit a booking as a guest or signed-in customer.
- View their own bookings.
- Cancel a pending booking.
- Request cancellation of a confirmed booking.
- Cannot approve, assign staff, edit service prices, or record payments.

### Business owner
- Manage one business.
- Create, update, activate, and deactivate services.
- Add, edit, deactivate cleaners.
- View bookings for their business.
- Approve/reject pending bookings.
- Assign a cleaner at approval.
- Cancel bookings.
- Approve/reject customer cancellation requests.
- Record offline payment status and method.
- View basic booking/payment summaries.

### Cleaner
- View only their own assigned jobs.
- View job time, service, and customer-provided service address/instructions needed to perform the job.
- Mark an assigned job in progress and completed.
- Cannot change booking price, assign another cleaner, or see other cleaners' private information.

## 2. Booking lifecycle

Proposed statuses:
- `pending`
- `confirmed`
- `rejected`
- `in_progress`
- `completed`
- `cancelled`

Allowed transitions:
- Customer creates booking → `pending`.
- Owner approves pending booking and assigns cleaner → `confirmed`.
- Owner rejects pending booking → `rejected`.
- Customer cancels pending booking → `cancelled`.
- Owner cancels pending or confirmed booking → `cancelled`.
- Cleaner starts confirmed job → `in_progress`.
- Cleaner completes in-progress job → `completed`.
- Customer requests cancellation of confirmed booking → cancellation request state is recorded separately; booking remains `confirmed` until owner decides.
- Owner approves cancellation request → booking becomes `cancelled`.
- Owner rejects cancellation request → request is closed; booking remains `confirmed`.

Never allow arbitrary status updates from the client. Enforce transitions in the backend.

## 3. Booking creation

Required booking information:
- Business and active service.
- Preferred date and start time.
- Customer name and phone.
- Customer email if the product requires email confirmation; otherwise optional.
- Service address.
- Optional access notes/special instructions.

The customer submits a preferred time, not a guaranteed slot. The owner confirms after reviewing business hours and cleaner availability.

At creation, snapshot:
- Service name.
- Service price and currency.
- Estimated duration.
- Requested start time and calculated end time.
- Customer contact and service address details required for the booking record.

Snapshot fields preserve historical booking details if the service is later edited or deactivated.

## 4. Scheduling and availability

- Each service has a fixed estimated duration.
- The owner assigns a cleaner when approving.
- The backend must prevent overlapping `confirmed` and `in_progress` bookings for the same cleaner.
- Availability must be checked on the server at approval time, not only in the UI.
- Handle race conditions: two approval requests must not both reserve overlapping time for the same cleaner.
- Cleaner working hours and business operating hours must be validated.
- Store timestamps consistently in UTC; use the business's IANA timezone for display and local-time validation.

**Approved MVP default:** owner manages weekly business hours and each cleaner's weekly working hours; owner can add date-specific unavailable periods for cleaners. Do not create a complex shift/leave planner.

Locked scheduling rules are recorded in section 12.

## 5. Services

Service fields:
- Name.
- Description.
- Fixed price.
- Currency.
- Estimated duration in minutes.
- Active/inactive status.

Rules:
- Only active services can be newly booked.
- Editing a service does not change existing booking snapshots.
- Inactive services remain visible in historical bookings but cannot receive new bookings.
- Price must be non-negative; duration must be a positive integer.

## 6. Customer accounts and guest booking

- Customer account is optional.
- Guest booking captures sufficient contact details.
- Signed-in customers can view bookings associated with their account.
- Guest booking management must use an unguessable, high-entropy access token or secure verification flow.
- Do not expose guest bookings by sequential ID, email-only lookup, or phone-only lookup.
- Never let a customer access another customer's booking by changing a URL parameter.

## 7. Payment

- No online payment processing.
- Customer pays the business outside BookFlow.
- Owner manually records payment.

**Approved MVP payment states:** `unpaid`, `paid`.
Fields: status, method (`cash`, `bank_transfer`, `other`), amount, paid-at timestamp, recorded-by owner.

Do not calculate revenue from confirmed booking value. Revenue summaries use recorded paid amounts only. Partial payments are excluded from the MVP. If partial payments are later required, introduce a payment transactions table rather than weakening the meaning of `paid`.

## 8. Cancellation

- Customer may cancel a pending booking.
- Customer requests cancellation for a confirmed booking.
- Owner approves or rejects a cancellation request.
- Owner may cancel a pending or confirmed booking.
- Record who initiated the cancellation, decision, reason (optional), and timestamps.
- Customer may cancel a `pending` booking, or request cancellation of a `confirmed` booking, at any time before the job is `in_progress`.
- Once a job is `in_progress`, `completed`, `rejected`, or `cancelled`, customer cancellation is not allowed.
- Owner decides cancellation requests. Do not silently auto-cancel confirmed jobs.

## 9. Notifications

MVP:
- Show current booking status in the relevant customer/owner/cleaner views.
- Provide clear success/error feedback after actions.

Optional later:
- Email notifications for booking created, approved, rejected, cancellation decision, and assignment.
- Do not make an external email provider a blocker for core booking logic.

## 10. Non-functional requirements

- Strong tenant isolation at API and database boundaries.
- Authentication and role authorization for every protected operation.
- Server-side validation for every input.
- Safe handling of concurrent booking approvals.
- Consistent error format and HTTP status codes.
- Accessible responsive UI.
- No secrets in client bundles or repository.
- Audit-relevant changes include actor and timestamps.
- Automated tests for state transitions, tenant isolation, and schedule conflicts.
- Store timestamps in UTC; use business timezone for local schedules.

## 11. Definition of done

A feature is complete when:
- Its user story and acceptance criteria pass.
- Server-side validation and authorization exist.
- Loading, empty, success, and error states are implemented.
- Critical logic has automated tests.
- Tenant boundaries are tested.
- The UI works on desktop and mobile widths.
- Documentation is updated.

## 12. Locked MVP decisions

These defaults were approved for the portfolio MVP. Do not silently change them.

- **Currency:** one ISO 4217 currency per business. Demo default: `ETB`.
- **Timezone:** one IANA timezone per business. Demo default: `Africa/Addis_Ababa`. Store timestamps in UTC; display owner and cleaner times in the business timezone; label customer-facing times with that timezone.
- **Hours:** weekly business hours, weekly cleaner working hours, and date-specific cleaner unavailability. Weekday `0` = Sunday through `6` = Saturday. Overnight hours are out of scope; opening/start must be before closing/end.
- **Job window:** a confirmed job must fit fully inside business hours and the assigned cleaner's working hours. No buffer time between jobs.
- **Booking window:** customers may request a start at least 2 hours ahead and at most 60 days ahead.
- **Approval time:** owner may confirm the requested time or set a different scheduled start. End time is derived from the booking duration snapshot.
- **Cleaner unavailable after confirmation:** owner cancels the booking. No automatic cancellation and no reassignment flow in the MVP.
- **Address:** required free-text service address. No geographic service-area rules.
- **Guest access:** high-entropy token returned once at booking creation; store only a hash; expire 30 days after the appointment ends.
- **Notifications:** in-app status and action feedback only. Email/SMS later.
- **Booking email:** optional. Phone is required.
- **Cleaner login:** included. Owner adds a cleaner; the cleaner account links by email.
- **Cleaner unable to attend:** out of MVP. Owner cancels.
- **Database access:** Express verifies the Supabase JWT, uses server-side database credentials, and enforces tenant scope in every query. RLS is defense in depth. The service-role key never goes to the browser. See `docs/adr/0001-auth-and-database-access.md`.
