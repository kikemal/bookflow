# ADR 0001: Authentication and database access

- Status: Accepted
- Date: 2026-12-28

## Context

BookFlow is a multi-tenant booking app. Customers, owners, and cleaners authenticate with Supabase Auth. The Express API owns business rules, tenant isolation, and booking state transitions.

Supabase service-role credentials bypass Row Level Security. If those credentials are used carelessly, a missing `business_id` filter can leak another tenant's data.

## Decision

- The web app uses the Supabase anon key only for authentication and session handling.
- Protected business operations go through the Express API with a Bearer access token.
- Express verifies the Supabase JWT on the server and resolves role and business membership from trusted database records.
- The API uses server-side database credentials. Every owner, cleaner, and customer query must enforce tenant or identity scope in application code.
- RLS remains enabled as defense in depth. It is not the only authorization control.
- The service-role key stays on the API host and is never sent to the browser.
- Guest booking access uses a high-entropy token. Only a hash is stored.

## Consequences

- Authorization tests must cover cross-tenant access even if RLS policies exist.
- A leaked service-role key is a critical incident and must be rotated immediately.
- Frontend code must not treat browser-supplied `businessId`, `role`, `ownerId`, `cleanerId`, or `customerId` as authoritative.
