# Deployment guide

BookFlow has three parts: the database and sign-in on Supabase, the API on any Node.js host, and the web app on Vercel. This guide has not been run end to end yet, so check each step as you go.

Enter secrets only in each host's settings page. Never commit them or paste them into chat.

## 1. Supabase

Use a separate project for production.

1. Enable email and password sign-in, and keep **Confirm email** on.
2. Set up custom SMTP, or sign-up emails will not reach the public.
3. Copy the database connection string. The direct connection needs IPv6. If your API host only has IPv4, use the **Session pooler** string instead.
4. Download the CA certificate from the database's SSL settings.
5. From your computer, set `DATABASE_URL` in `apps/api/.env` to the production database, run `npm run migrate`, then change it back. The command skips migrations that were already applied.

## 2. API

Any host that runs Node.js 26 works. Deploy from the repository root, because the API uses `packages/shared`.

| Setting      | Value                                                                 |
| ------------ | --------------------------------------------------------------------- |
| Install      | `npm ci --include=dev`                                                |
| Build        | `npm run build -w @bookflow/shared && npm run build -w @bookflow/api` |
| Start        | `npm run start -w @bookflow/api`                                      |
| Health check | `/health`                                                             |
| Instances    | 1, because rate limits are kept in memory                             |

`--include=dev` matters: with `NODE_ENV=production`, npm otherwise skips TypeScript and the build fails.

Settings:

- `NODE_ENV=production`
- `CORS_ORIGIN`: the web app's address, such as `https://bookflow.example.com`, without a trailing slash
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `DATABASE_URL`
- `GUEST_TOKEN_PEPPER`: a new random value, different from the local one. Create it with `node -e "console.log(crypto.randomBytes(32).toString('hex'))"`
- `DATABASE_CA_CERT`: the certificate from step 1. Line breaks may be written as `\n`. Without it, the connection is encrypted but the server is not verified
- `TRUST_PROXY_HOPS`: how many proxies the host puts in front of the API. Check the host's documentation. At `0` behind a proxy, all visitors share one rate limit. Too high, and visitors can avoid the limit
- `PORT`: most hosts set this themselves

If a required setting is missing, the API stops at startup and names it in the log.

## 3. Web app

On Vercel, import the repository and set:

| Setting        | Value                                                                             |
| -------------- | --------------------------------------------------------------------------------- |
| Root directory | `apps/web`                                                                        |
| Build command  | `cd ../.. && npm run build -w @bookflow/shared && npm run build -w @bookflow/web` |
| Node.js        | 26                                                                                |

Add `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. They are built into the pages, so redeploy after changing them.

Preview deployments have their own addresses, which `CORS_ORIGIN` does not allow. They load, but cannot reach the API.

## 4. Connect them

1. Set the API's `CORS_ORIGIN` to the final web address.
2. In Supabase, under **Authentication > URL Configuration**, set the Site URL to the web address and add `https://<web address>/account` and `https://<web address>/reset-password` to the Redirect URLs.

## 5. Check the live site

1. Open `https://<api address>/health`.
2. Sign up as an owner and open the link in the email. Then sign out and try **Forgot password?**
3. Create a business, a service, opening hours, and a cleaner with working hours.
4. In a private window, book as a guest.
5. Approve the booking, complete it as the cleaner, and record the payment.
6. In the API's log, check that no errors were recorded.

To undo a bad release, redeploy the previous version on the host. Database migrations are not undone automatically, so back up the database before running a new one.
