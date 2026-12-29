# BookFlow — Project Context

## 1. Product summary

BookFlow is a multi-tenant booking and operations platform for small cleaning and home-service businesses. It lets customers request a service appointment while business owners manage services, bookings, cleaners, assignments, and basic payment records.

**Portfolio objective:** demonstrate the engineering of a real full-stack business application: customer workflows, REST APIs, relational data modeling, authorization, multi-tenant isolation, scheduling rules, validation, error handling, testing, and deployment.

This is a portfolio MVP, not a claim that the product is already used by commercial cleaning businesses.

## 2. Problem hypothesis

Small cleaning businesses may coordinate jobs through phone calls, WhatsApp, spreadsheets, or manual calendars. This can make it harder to track booking requests, assign staff, avoid schedule conflicts, and understand completed work and payments.

This is a hypothesis to validate—not an established market fact. Do not write marketing copy claiming proven customer demand or measured business outcomes unless real evidence is collected.

## 3. Target users

- **Customer:** finds a business's services, requests an appointment, and tracks the booking.
- **Business owner:** manages one business, services, cleaners, booking decisions, assignments, and payment records.
- **Cleaner:** views assigned jobs and updates job progress.

Platform administrator is out of scope for the MVP.

## 4. Core product workflow

1. A customer chooses a business and an active service.
2. The customer requests a preferred date and start time, and supplies contact and service-address details.
3. The booking is created with `pending` status.
4. The owner reviews the request and checks the business schedule and cleaner availability.
5. The owner approves or rejects the request.
6. At approval, the owner assigns a cleaner. The backend must reject overlapping confirmed/in-progress jobs for that cleaner.
7. The cleaner views the assignment and updates the job to in-progress and then completed.
8. The owner records offline payment status and method.

The customer does not choose a generated availability slot in the initial version. The customer submits a preferred date/time request; the owner confirms or rejects it.

## 5. Confirmed product decisions

- Multiple businesses share one application, but their data must remain isolated.
- One owner manages one business in the MVP.
- Each cleaner belongs to one business.
- Customer registration is optional; guest booking is supported.
- Booking begins as `pending`.
- Owner approves or rejects requests.
- Cleaner assignment happens when the owner approves.
- Services have fixed prices and fixed estimated durations.
- Changing a service price or duration must not rewrite existing bookings. Store a snapshot on each booking.
- No online payment gateway in the MVP.
- Customer pays the business offline; owner manually records payment.
- A customer may cancel a pending booking directly.
- For a confirmed booking, customer submits a cancellation request; owner decides.
- Owner can cancel a booking.
- Cleaners can view their assigned appointments and update progress.

## 6. Proposed stack

Use this stack unless repository discovery reveals a strong reason to adjust:

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS.
- **Backend:** Node.js + Express REST API, TypeScript.
- **Authentication:** Supabase Auth.
- **Database:** Supabase-hosted PostgreSQL.
- **Validation:** Zod (shared schemas where practical).
- **API documentation:** OpenAPI specification or maintained endpoint documentation.
- **Testing:** Vitest/Jest for unit tests; Supertest for Express API integration tests; Playwright for a small number of end-to-end flows if feasible.
- **Charts:** Recharts only where analytics needs them.
- **Email:** optional later; do not block MVP on email integration.
- **Deployment:** Vercel for frontend; a suitable Node host for Express; Supabase for Auth/PostgreSQL.

The Express API verifies Supabase access tokens and performs business logic. Never expose the Supabase service-role key to the browser. Prefer a least-privilege database access strategy. If using a service-role connection in the backend, enforce tenant authorization in every service/query and test it; service-role access bypasses RLS. Do not assume RLS protects a service-role query.

## 7. MVP boundaries

Include:
- Public business/service browsing.
- Guest and authenticated customer booking.
- Customer booking list/details and allowed cancellation actions.
- Owner business profile and service management.
- Owner cleaner/staff management.
- Owner booking approval/rejection and cleaner assignment.
- Cleaner assigned-job list and status updates.
- Offline payment recording.
- Basic operational summary based on recorded payments and booking states.
- Secure tenant isolation and schedule-conflict prevention.

Exclude for now:
- Online payments, subscriptions, invoices, tax accounting.
- Multi-location businesses.
- Multiple owner accounts per business.
- Dynamic pricing, coupons, packages, tips.
- Customer ratings/reviews and chat.
- Automated cleaner routing or map optimization.
- Recurring bookings.
- Platform admin console.
- Native mobile application.

## 8. Product success criteria for the portfolio MVP

- A complete customer-to-owner-to-cleaner booking flow works.
- A cleaner cannot be double-booked through concurrent approval requests.
- A user from Business A cannot access Business B data by changing IDs.
- Guest bookings can be securely looked up or managed without exposing public sequential IDs.
- Existing booking price/duration snapshots remain unchanged when a service is edited.
- Payment totals reflect recorded payments, not merely booking prices.
- Tests cover critical state transitions, tenant boundaries, and scheduling conflicts.
- The README clearly distinguishes implemented features from planned features.

## 9. Requirements decisions

The previously open MVP decisions were approved on 2026-12-28 and recorded in `REQUIREMENTS.md` section 12. Implement against those locked defaults.
