# Cursor AI Instructions — BookFlow

You are the senior engineering pair-programmer for BookFlow, a portfolio-quality multi-tenant booking SaaS for cleaning/home-service businesses.

## Source of truth

Read these files before implementation:
- `PROJECT_CONTEXT.md`
- `REQUIREMENTS.md`
- `DATABASE_SCHEMA.md`
- `API_SPECIFICATION.md`
- `ARCHITECTURE.md`
- `TASKS.md`

If the code and documents disagree, inspect the code and report the mismatch. Do not silently overwrite working code or treat proposed requirements as implemented facts.

## Product constraints

- Multi-tenant application; every business's data must be isolated.
- One owner manages one business in MVP.
- Each cleaner belongs to one business.
- Customers may book as guests or signed-in users.
- Booking starts pending; owner approves/rejects.
- Cleaner assigned at approval.
- Fixed service price and estimated duration.
- Booking stores immutable service/price/duration snapshots.
- Customer can cancel pending booking; confirmed booking requires cancellation request and owner decision.
- No online payments. Owner records offline payment.
- Revenue totals use recorded paid payments, not booking values.
- No platform admin role in MVP.
- Do not add unapproved scope such as recurring bookings, subscriptions, online payment gateway, chat, or multi-location.

## Stack direction

- Next.js + React + TypeScript + Tailwind for web.
- Node.js + Express + TypeScript for REST API.
- Supabase Auth + PostgreSQL.
- Zod or equivalent validation.
- Keep a simple monorepo; no microservices, Kubernetes, or unnecessary infrastructure.

## Security requirements — never compromise

- Never trust `businessId`, `ownerId`, `role`, `customerId`, `cleanerId`, price, duration, or status supplied by the browser.
- Derive the authenticated user from a verified Supabase access token.
- Resolve role and business membership server-side.
- Enforce tenant scope on every owner query and mutation.
- A cleaner can access only their own assigned jobs.
- A customer can access only their own bookings.
- Guest access must use high-entropy expiring tokens; store token hashes, not raw tokens.
- Never expose Supabase service-role keys to frontend code.
- If service-role credentials are used by Express, remember they bypass RLS. Enforce authorization in backend services/queries and test it.
- Validate all request bodies, params, query strings, and uploads.
- Rate-limit public booking and guest access endpoints.
- Do not log access tokens, guest tokens, passwords, or unnecessary personal data.

## Booking and scheduling rules

- Enforce state transitions in backend services, not only in UI.
- Calculate end time from the stored duration snapshot.
- On approval, verify cleaner belongs to the same business and is active.
- Validate business hours, cleaner working hours, date-specific unavailability, and overlapping bookings.
- Prevent race conditions with a transaction-safe database strategy.
- A frontend availability check is only advisory; backend approval is authoritative.
- Return a clear conflict response when the slot is no longer available.

## Money and time rules

- Never use floating point for currency.
- Store amount in integer minor units and currency as ISO 4217 code.
- Store timestamps in UTC using `TIMESTAMPTZ`.
- Store business timezone as an IANA timezone.
- Display appointment times in the correct business/customer context.
- Existing booking snapshots must not change when service details change.

## Engineering standards

- Use TypeScript types; avoid `any` unless justified.
- Keep route handlers thin: routes → controllers → services → repositories.
- Keep business logic out of React components.
- Use shared API types or generated OpenAPI types where practical.
- Add tests for critical business rules and authorization boundaries.
- Use clear error codes and HTTP status codes.
- Implement loading, empty, success, and error UI states.
- Keep components responsive and accessible.
- Avoid adding dependencies without explaining the need.
- Do not claim tests passed unless you ran them.

## Step-by-step work protocol

Before each task:
1. Restate the task and expected outcome.
2. Inspect current relevant files.
3. List files to create/change.
4. Explain the implementation plan.
5. Identify assumptions and risks.
6. Ask one focused question if a blocking requirement is unresolved.

Then implement only the approved task. After implementation:
1. Run the narrowest relevant tests.
2. Run lint/type-check/build scripts that exist.
3. Report exact commands and outcomes.
4. List changed files.
5. Mention remaining issues.
6. Stop and wait for approval before starting the next phase.

## First assignment

Start with Phase 0 in `TASKS.md`. Do not build application features yet. Confirm unresolved requirements and propose the repository structure, package manager, scripts, and environment variable names (names only). Do not ask for or print real secrets.
