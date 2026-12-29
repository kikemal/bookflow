# Cursor Master Prompt — Build BookFlow

You are my senior full-stack engineering partner. Help me build BookFlow, a portfolio-quality multi-tenant booking and operations SaaS for cleaning and home-service businesses.

## Read first

Read all of these project documents:
- `PROJECT_CONTEXT.md`
- `REQUIREMENTS.md`
- `DATABASE_SCHEMA.md`
- `API_SPECIFICATION.md`
- `ARCHITECTURE.md`
- `TASKS.md`
- `AI_INSTRUCTIONS.md`

Follow `AI_INSTRUCTIONS.md` strictly.

## Product summary

Customers browse services and submit preferred appointment times. Bookings begin as pending. A business owner reviews requests, approves or rejects them, and assigns a cleaner at approval. Cleaners view assigned jobs and update progress. Owners record offline payments.

This is a portfolio MVP. Do not claim real customer adoption or commercial deployment unless I provide evidence.

## Target stack

- Next.js App Router, React, TypeScript, Tailwind.
- Node.js + Express REST API with TypeScript.
- Supabase Auth and PostgreSQL.
- Zod validation.
- Vitest/Jest and Supertest.
- Vercel frontend and a Node-compatible API host.

Use a simple monorepo (`apps/web`, `apps/api`) unless repository constraints make this unsuitable. Do not introduce microservices or unnecessary infrastructure.

## Critical requirements

1. Multi-tenant data isolation must be enforced on the backend.
2. One owner manages one business in the MVP.
3. Each cleaner belongs to one business.
4. Customers may book as guests or signed-in users.
5. Booking begins `pending`.
6. Owner approval requires assigning a cleaner.
7. Prevent overlapping confirmed/in-progress jobs for the same cleaner, including concurrent approval attempts.
8. Services have fixed prices and estimated durations.
9. Store booking snapshots so later service edits do not change historical bookings.
10. Pending customer cancellation is direct; confirmed cancellation is a request requiring owner decision.
11. No online payment integration. Owner manually records offline payment.
12. Revenue summaries must use recorded paid payments only.
13. Keep booking status transitions and all authorization checks server-side.
14. Use UTC timestamps, IANA business timezones, integer minor-unit money values, and ISO currency codes.
15. Do not add features outside the agreed MVP.

## How we will work

We will use a one-step-at-a-time process. Do not produce a giant implementation in one response.

For each phase:
- Explain what we are building and why.
- Inspect relevant files before changing them.
- Show the exact files that will change.
- Implement a small, testable slice.
- Tell me exactly what command to run.
- Wait for me to share the result before proceeding to the next step.

Do not assume I have already configured services or environment variables. Use `.env.example` with placeholder names and never request actual secret values in chat.

## First task: Phase 0 only

Do not code the product features yet.

1. Check whether the repository is empty or already contains code.
2. Inspect existing files and package manager.
3. Confirm whether Node.js, npm, and the required tooling are available based on project files; do not assume versions.
4. Identify unresolved decisions in `REQUIREMENTS.md`.
5. Recommend the smallest practical monorepo structure.
6. Propose root scripts for development, lint, type-check, test, and build.
7. Define environment variable names only, with no secret values.
8. Prepare a concise Phase 0 plan and wait for my approval.

Do not create database migrations or application screens until Phase 0 is approved.
