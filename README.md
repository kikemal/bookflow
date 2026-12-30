# BookFlow

A booking and operations platform for cleaning and home-service businesses. Customers request a booking, the owner approves it and assigns a cleaner, the cleaner does the job, and the owner records the payment.

> **Portfolio demo.** BookFlow is not a commercial product and has no real customers. All names and contact details in the tests and screenshots are made up. It records offline payments only and never takes card details.

## Screenshots

| Customer: business page                                                    | Owner: approve and assign                                                                        |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![Business page with a booking form](docs/screenshots/business-page.png)   | ![Booking details with a form to assign a cleaner](docs/screenshots/approve-booking.png)         |
| **Cleaner: assigned jobs**                                                 | **Owner: overview**                                                                              |
| ![Cleaner job list with a start button](docs/screenshots/cleaner-jobs.png) | ![Owner overview with booking counts and payments received](docs/screenshots/owner-overview.png) |

## What it does

- **Customers** browse businesses and book as a guest or with an account. They can cancel a pending booking, or ask to cancel a confirmed one.
- **Owners** manage services, opening hours, cleaners, and bookings, and see booking counts and payments received.
- **Cleaners** see only their own jobs, and start and complete them.

Rules the API and database enforce:

- Each business sees only its own data. Another business's records return `404`.
- A cleaner cannot be double-booked, even when two approvals arrive at the same moment.
- Changing a service never changes the price or duration of existing bookings.
- Guest links use random tokens that expire. Only a hash is stored.
- Revenue counts recorded payments, not booking prices.

## Architecture

```mermaid
flowchart LR
  U[Customer, owner, cleaner] --> W[Next.js web app]
  W -->|sign up, sign in| S[Supabase Auth]
  W -->|access token| A[Express API]
  A -->|verify token| S
  A --> D[(Supabase PostgreSQL)]
```

The browser never reads the database directly. `ARCHITECTURE.md` has the details.

```text
apps/web                 Next.js, React, Tailwind CSS
apps/api                 Express REST API
packages/shared          Zod schemas and types used by both
supabase/migrations      PostgreSQL schema
docs                     Deployment guide, decisions, screenshots
```

## Setup

You need Node.js 26+, npm 11+, and a [Supabase](https://supabase.com) project for sign-in and data.

1. Install the packages:

   ```bash
   npm install
   ```

2. Create the env files. On macOS or Linux, use `cp` and forward slashes.

   ```bash
   copy apps\web\.env.example apps\web\.env.local
   copy apps\api\.env.example apps\api\.env
   ```

3. Fill them in from the Supabase dashboard. See [Settings](#settings). Never commit these files or paste real keys into chat.
4. In Supabase, enable email and password sign-in and keep **Confirm email** on. Cleaner accounts are linked by confirmed email, so turning it off would let anyone claim a cleaner's access.
5. Under **Authentication > URL Configuration**, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/account` to the Redirect URLs.
6. Create the tables, then start both apps:

   ```bash
   npm run migrate
   npm run dev
   ```

The web app runs on <http://localhost:3000> and the API on <http://localhost:4000>.

Supabase's built-in email service only delivers to members of your Supabase organization, with a low hourly limit. Set up custom SMTP before inviting anyone else.

## Settings

Web (`apps/web/.env.local`). These are public and end up in the browser:

| Name                            | Value                    |
| ------------------------------- | ------------------------ |
| `NEXT_PUBLIC_API_URL`           | Address of the API       |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase project URL     |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public anon key |

API (`apps/api/.env`). Keep these private:

| Name                 | Value                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------- |
| `NODE_ENV`           | `production` when deployed. The API then refuses to start with missing settings              |
| `PORT`               | Port to listen on, `4000` by default                                                         |
| `CORS_ORIGIN`        | Address of the web app, without a trailing slash                                             |
| `SUPABASE_URL`       | Supabase project URL                                                                         |
| `SUPABASE_ANON_KEY`  | Supabase public anon key                                                                     |
| `DATABASE_URL`       | PostgreSQL connection string                                                                 |
| `GUEST_TOKEN_PEPPER` | At least 32 random characters. Changing it breaks existing guest links                       |
| `TRUST_PROXY_HOPS`   | Number of proxies in front of the API, `0` by default                                        |
| `DATABASE_CA_CERT`   | Optional. The database's CA certificate, so the API can verify which server it is talking to |

No code uses `SUPABASE_SERVICE_ROLE_KEY`. Leave it out, and never put it in the web app.

## Tests

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run e2e
```

- `npm run test` runs the unit and API tests. It also starts a temporary PostgreSQL to test the real SQL, including simultaneous approvals and two businesses kept apart.
- `npm run e2e` runs the whole journey in a browser, from guest booking to payment. It checks accessibility and a 320 px screen along the way. It uses the real web app, API, and migrations with a temporary database. **Supabase sign-in is replaced by a local stand-in**, so it does not prove that a real Supabase project is set up correctly.

Neither one connects to the database in your `.env`.

Before the first `npm run e2e`, install a browser with `npx playwright install chromium`. To use installed Edge or Chrome instead, set `PLAYWRIGHT_CHANNEL` to `msedge` or `chrome`. Set `SCREENSHOTS=1` to update the images above. The test leaves a web build with test addresses in `apps/web/.next`, so run `npm run build` again before `npm run start`.

On Windows, the temporary PostgreSQL needs the [Microsoft Visual C++ Redistributable (x64)](https://aka.ms/vs/17/release/vc_redist.x64.exe). Without it, `npm run test` skips the database tests and `npm run e2e` stops. CI runs everything.

## Deployment

See the [deployment guide](docs/DEPLOYMENT.md).

## Known limits

- Not deployed yet.
- No forgot-password page and no way to resend a confirmation email.
- No email or SMS notifications.
- Guest links expire after 30 days, but a booking can be up to 60 days ahead.
- Rate limits are kept in memory, so run a single API instance.

## More documentation

- [Requirements](REQUIREMENTS.md), [database schema](DATABASE_SCHEMA.md), [API](API_SPECIFICATION.md), and [architecture](ARCHITECTURE.md)
- [Authentication and database access decision](docs/adr/0001-auth-and-database-access.md)
- [Build plan](TASKS.md) and [Git workflow](GIT_WORKFLOW.md)
