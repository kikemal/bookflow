# Deployment guide

The database and sign-in run on Supabase, the API on Render, and the web app on Vercel. `render.yaml` and `apps/web/vercel.json` hold the build settings.

The build and start commands were tested in a clean copy of the repository. The steps on the hosts have not been run yet.

Enter secrets only on each host's settings page. Never commit them or paste them into chat.

## Before you start

- Merge everything into `main`. Both hosts deploy from it.
- If the database password was ever shared, reset it in Supabase first and update `apps/api/.env`.

## 1. Supabase

A demo can use the existing project. For real customers, create a separate one.

1. Keep email and password sign-in and **Confirm email** on.
2. Set up custom SMTP, or emails only reach members of your Supabase organization.
3. Copy the **Session pooler** connection string (port 5432). The direct connection needs IPv6.
4. Download the CA certificate from the database's SSL settings.
5. For a new project, put its connection string in `apps/api/.env` and run `npm run migrate`. It skips migrations that were already applied.

## 2. API on Render

1. In Render, choose **New > Blueprint** and connect the `kikemal/bookflow` repository.
2. Enter the values it asks for:

   | Setting             | Value                                                                       |
   | ------------------- | --------------------------------------------------------------------------- |
   | `CORS_ORIGIN`       | `http://localhost:3000` for now. Step 4 changes it                          |
   | `DATABASE_URL`      | The Session pooler connection string, with the password filled in           |
   | `DATABASE_CA_CERT`  | The text of the certificate file, so the API can verify the database server |
   | `SUPABASE_URL`      | The Supabase project URL                                                    |
   | `SUPABASE_ANON_KEY` | The public anon or publishable key. Never the service-role or secret key    |

3. Wait for the deploy, then open `https://<api address>/health`. It should say `"status":"ok"`.

If a required setting is missing, the API stops at startup and names it in the log. Render creates `GUEST_TOKEN_PEPPER` itself. Do not change it later, or existing guest links stop working.

The free plan sleeps after 15 minutes without visitors, and the next visit takes about a minute. Change `plan` in `render.yaml` to avoid that. Keep one instance, because rate limits are kept in memory.

## 3. Web app on Vercel

1. Import the same repository and set **Root Directory** to `apps/web`.
2. Add these settings. They are public and are built into the pages, so redeploy after changing them.

   | Setting                         | Value                                     |
   | ------------------------------- | ----------------------------------------- |
   | `NEXT_PUBLIC_API_URL`           | The Render address, without a final slash |
   | `NEXT_PUBLIC_SUPABASE_URL`      | The Supabase project URL                  |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The same public key as the API            |

3. Deploy and note the production address.

Preview deployments have other addresses, which `CORS_ORIGIN` does not allow. They load but cannot reach the API.

## 4. Connect them

1. In Render, set `CORS_ORIGIN` to the Vercel production address, without a final slash.
2. In Supabase, under **Authentication > URL Configuration**, set the Site URL to the Vercel address. Add `https://<web address>/account` and `https://<web address>/reset-password` to the Redirect URLs. Keep the `localhost` ones for development.

## 5. Check the live site

1. Sign up as an owner and open the link in the email. Then sign out and try **Forgot password?**
2. Create a business, a service, opening hours, and a cleaner with working hours.
3. In a private window, book as a guest.
4. Approve the booking, complete it as the cleaner, and record the payment.
5. In Render's log, check that no errors were recorded.

To undo a bad release, redeploy the previous version on the host. Migrations are not undone automatically, so back up the database before running a new one.

## Other hosts

The API runs on any host with Node.js 26. Use the commands from `render.yaml`, and set `TRUST_PROXY_HOPS` to the number of proxies that host uses. Too low, and all visitors share one rate limit. Too high, and visitors can avoid it.
