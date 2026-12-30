# BookFlow

BookFlow is a portfolio MVP for a multi-tenant booking and operations platform for cleaning and home-service businesses. It is a demonstration project, not a claim of commercial customer adoption.

## Current status

Phase 7 dashboards and UX polish is in place. Live data still needs a configured Supabase project and applied migrations.

Implemented now:

- npm workspaces with `apps/web`, `apps/api`, and `packages/shared`
- SQL migration for the BookFlow schema
- Express JWT verification and `/api/v1/me`
- Owner onboarding with one business per owner
- Tenant-scoped `GET /api/v1/owner/business`
- Sign-up with email confirmation, sign-in, sign-out, and account pages
- Business setup page for new owners
- Public business and active-service browsing
- Owner business profile update and service management
- Guest and signed-in customer booking requests with service snapshots
- Expiring, hashed guest access tokens
- Customer booking list, booking details, and pending cancellation
- Owner cleaner management, with cleaner accounts linked by verified email
- Weekly business and cleaner hours, and cleaner unavailable periods
- Owner booking queue and booking details with status history
- Booking approval with cleaner assignment, schedule checks, and double-booking prevention
- Booking rejection, owner cancellation, and cancellation requests for confirmed bookings
- Cleaner job list with start and complete actions
- Offline payment recording, with totals from recorded payments only
- Owner overview with booking counts and payments received
- Booking filters by status and date, in the business timezone
- Lint, type-check, test, and build scripts
- Environment variable examples with placeholder names only

Not implemented yet:

- A live Supabase project and applied production migrations
- Production deployment and end-to-end browser tests

## Stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS
- Backend: Node.js, Express, TypeScript
- Auth/database: Supabase Auth and PostgreSQL (Phase 1)
- Validation: Zod (later phases)
- Tests: Vitest and Supertest

## Repository layout

```text
apps/web                 Next.js frontend
apps/api                 Express REST API
packages/shared          Shared constants, types, and Zod schemas
supabase/migrations      PostgreSQL schema
docs/adr                 Architecture decision records
```

## Prerequisites

- Node.js 26+
- npm 11+

## Setup

```bash
npm install
```

Copy environment examples and keep real secrets out of Git:

```bash
copy .env.example apps\web\.env.local
copy .env.example apps\api\.env
```

On macOS or Linux, use `cp` instead of `copy`.

Placeholder values are enough to run the skeleton and automated tests. Live sign-in requires a Supabase project.

## Supabase setup

1. Create a Supabase project in the dashboard.
2. Enable email/password Auth and keep **Confirm email** on. Cleaner accounts are linked by confirmed email, so turning it off would let anyone claim a cleaner's access.
3. Copy the project URL, anon key, service-role key, and database URL into local env files.
4. Keep the service-role key on the API only.
5. Under **Authentication > URL Configuration**, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/account` to the Redirect URLs. Add the deployed address later.
6. For sign-up emails, note that Supabase's built-in email service only delivers to members of the project's organization and sends very few messages per hour. Set up custom SMTP before inviting anyone else.
7. Apply the schema:

```bash
npm run migrate -w @bookflow/api
```

You can also paste `supabase/migrations/20261228120000_init.sql` into the Supabase SQL editor.

Do not paste real keys into chat or commit `.env` files.

## Scripts

```bash
npm run dev         # start web and API together
npm run dev:web     # Next.js on http://localhost:3000
npm run dev:api     # Express on http://localhost:4000
npm run lint
npm run typecheck
npm run test
npm run build
npm run format
```

`npm run test` also starts a temporary local Postgres to test the real SQL and concurrent approvals. It never connects to `DATABASE_URL`. On Windows this part needs the [Microsoft Visual C++ Redistributable (x64)](https://aka.ms/vs/17/release/vc_redist.x64.exe) and is skipped without it. CI always runs it.

Health check:

```bash
curl http://localhost:4000/health
```

## Environment variable names

Web:

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

API:

- `NODE_ENV`
- `PORT`
- `CORS_ORIGIN`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- `GUEST_TOKEN_PEPPER` (at least 32 random characters when `NODE_ENV=production`; changing it invalidates existing guest tokens)

Never put `SUPABASE_SERVICE_ROLE_KEY` in frontend environment files.

## Documentation

- `PROJECT_CONTEXT.md`
- `REQUIREMENTS.md`
- `DATABASE_SCHEMA.md`
- `API_SPECIFICATION.md`
- `ARCHITECTURE.md`
- `TASKS.md`
- `AI_INSTRUCTIONS.md`
- `GIT_WORKFLOW.md`
- `docs/adr/0001-auth-and-database-access.md`

## Git

Default branch: `main`  
Remote: `https://github.com/kikemal/bookflow`

Use short-lived feature branches and pull requests. Do not commit `.env` files or secrets.
