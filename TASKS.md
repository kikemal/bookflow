# BookFlow — Phased Implementation Plan

Build incrementally. Do not generate the whole application in one Cursor request.

## Phase 0 — Requirements lock and repository setup

- [x] Confirm unresolved decisions in `REQUIREMENTS.md`.
- [x] Choose business currency and timezone behavior.
- [x] Confirm business/cleaner weekly hours and date-specific unavailability.
- [x] Confirm booking lead-time window and cancellation rule.
- [x] Confirm address fields and payment states.
- [x] Create repository and proposed monorepo structure.
- [x] Configure TypeScript, linting, formatting, environment examples.
- [x] Add README and CI workflow.
- [x] Create architecture decision record for auth/database access model.

**Exit:** requirements approved and clean project skeleton runs locally.

## Phase 1 — Database and authentication foundation

- [x] Create Supabase project.
- [ ] Configure Supabase Auth.
- [x] Create migrations for businesses, services, cleaners, customers, bookings, payments, and history.
- [x] Add constraints and indexes.
- [x] Implement owner onboarding: one business per owner.
- [x] Implement role/business membership lookup.
- [x] Implement Express JWT verification middleware.
- [x] Test that service-role credentials never reach frontend.
- [x] Add tenant-isolation integration tests.

**Exit:** users authenticate and backend resolves their correct role and tenant.

## Phase 2 — Business profile and service management

- [x] Public business profile endpoint/page.
- [x] Owner business profile read/update.
- [x] Owner service create/list/update/deactivate.
- [x] Validate price, currency, and duration.
- [x] Enforce tenant ownership for every operation.
- [x] Public service browsing only returns active services.
- [x] Add tests for cross-tenant access and inactive service booking prevention.

**Exit:** owner can manage services; customers can browse public active services.

## Phase 3 — Customer booking flow

- [x] Customer booking form.
- [x] Guest booking creation.
- [x] Optional signed-in customer association.
- [x] Store immutable service/price/duration snapshots.
- [x] Generate secure guest access token; store only token hash.
- [x] Customer booking list/detail for authenticated customers.
- [x] Guest booking access flow.
- [x] Pending booking cancellation.
- [x] Add validation and API integration tests.

**Exit:** customer can submit a pending booking and securely view permitted booking details.

## Phase 4 — Cleaner and availability management

- [x] Owner add/edit/deactivate cleaner.
- [x] Cleaner login mapping (if included in MVP).
- [x] Business weekly opening hours.
- [x] Cleaner weekly working hours.
- [x] Cleaner date-specific unavailability.
- [x] Validate cleaner belongs to same business.
- [x] Build owner booking queue and detail view.

**Exit:** owner can maintain the team and availability data needed for safe assignment.

## Phase 5 — Approval, assignment, and cancellation

- [ ] Owner approve pending booking and assign cleaner.
- [ ] Owner reject pending booking with optional reason.
- [ ] Implement backend availability validation.
- [ ] Implement concurrency-safe overlap prevention.
- [ ] Customer confirmed-booking cancellation request.
- [ ] Owner approve/reject cancellation request.
- [ ] Owner cancellation.
- [ ] Booking status history.
- [ ] Tests for every allowed/forbidden state transition.
- [ ] Concurrent approval test.

**Exit:** complete booking lifecycle works without double-booking a cleaner.

## Phase 6 — Cleaner workflow and offline payments

- [ ] Cleaner sees only own assigned jobs.
- [ ] Cleaner marks confirmed job in progress.
- [ ] Cleaner marks in-progress job completed.
- [ ] Owner records offline payment status/method/amount.
- [ ] Payment totals derive from recorded paid payments only.
- [ ] Add role/tenant tests.

**Exit:** booking can be completed and payment recorded accurately.

## Phase 7 — Dashboards and UX polish

- [ ] Owner summary: pending, upcoming, in-progress, completed bookings.
- [ ] Paid revenue summary using payment records.
- [ ] Search/filter bookings by status/date.
- [ ] Responsive customer, owner, cleaner views.
- [ ] Loading, empty, error, and success states.
- [ ] Accessible labels, keyboard interactions, focus states.
- [ ] Avoid dashboard features that do not support a real workflow.

**Exit:** portfolio-quality end-to-end user experience.

## Phase 8 — QA, deployment, and portfolio presentation

- [ ] Run unit, integration, and end-to-end tests.
- [ ] Test tenant isolation using at least two businesses.
- [ ] Test booking conflict under concurrent approval.
- [ ] Test timezones and daylight-saving behavior where relevant.
- [ ] Test guest access token expiry/revocation.
- [ ] Deploy frontend, API, and database.
- [ ] Configure production secrets and CORS.
- [ ] Write setup instructions and API documentation.
- [ ] Add screenshots and a short architecture diagram to README.
- [ ] Clearly label this as a portfolio/demo project unless real business use is established.

## Working agreement with Cursor

For each task:
1. Explain the goal.
2. Inspect the relevant files.
3. Name the exact files to change.
4. Implement one small vertical slice.
5. Run the relevant test.
6. Report exact results.
7. Wait for approval before moving to the next phase.

Do not skip directly from Phase 0 to a full app generation.
