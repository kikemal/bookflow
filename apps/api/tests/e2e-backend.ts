/**
 * The backend for the browser test: a throwaway Postgres, the real migrations, the real
 * API in production mode, and a small stand-in for Supabase Auth. Every setting is set
 * here before the API loads, so nothing from .env is used.
 */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import express, { type Request } from "express";

const API_PORT = 4100;
const AUTH_PORT = 4101;
const DATABASE_PORT = 4102;
const WEB_ORIGIN = "http://localhost:3100";

type User = {
  id: string;
  email: string;
  password: string;
  confirmedAt: string | null;
};
type Email = { type: "signup" | "recovery"; redirectTo: string; used: boolean };

const users = new Map<string, User>();
const sessions = new Map<string, User>();
/** The newest email to each address. Older links stop working. */
const inbox = new Map<string, Email>();

const publicUser = (user: User) => ({
  id: user.id,
  aud: "authenticated",
  role: "authenticated",
  email: user.email,
  email_confirmed_at: user.confirmedAt,
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
});

function createSession(user: User) {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const token = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: user.id, exp: expiresAt, jti: randomUUID() }),
    "stand-in",
  ].join(".");
  sessions.set(token, user);
  return {
    access_token: token,
    refresh_token: randomUUID(),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
  };
}

/** Only the Supabase Auth routes the app uses, with the same response shapes. */
function createAuthStandIn() {
  const app = express();
  app.use((req, res, next) => {
    res.set({
      "Access-Control-Allow-Origin": WEB_ORIGIN,
      "Access-Control-Allow-Headers": req.get("access-control-request-headers") ?? "",
      "Access-Control-Allow-Methods": "GET, POST, PUT",
      // Makes the client read `code` from errors, as it does with Supabase.
      "Access-Control-Expose-Headers": "x-supabase-api-version",
      "x-supabase-api-version": "2024-01-01",
    });
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json());

  const sendEmail = (req: Request, type: Email["type"]) => {
    inbox.set(req.body.email, {
      type,
      redirectTo: String(req.query.redirect_to),
      used: false,
    });
  };
  const signedInUser = (req: Request) =>
    sessions.get(req.get("authorization")?.replace("Bearer ", "") ?? "");

  app.post("/auth/v1/signup", (req, res) => {
    const user: User = {
      id: randomUUID(),
      email: req.body.email,
      password: req.body.password,
      confirmedAt: null,
    };
    users.set(user.email, user);
    sendEmail(req, "signup");
    res.json(publicUser(user));
  });

  // Both answer the same way whether or not the account exists.
  app.post("/auth/v1/resend", (req, res) => {
    if (users.get(req.body.email)?.confirmedAt === null) sendEmail(req, "signup");
    res.json({});
  });
  app.post("/auth/v1/recover", (req, res) => {
    if (users.has(req.body.email)) sendEmail(req, "recovery");
    res.json({});
  });

  // The single-use link in the newest email.
  app.get("/auth/v1/verify", (req, res) => {
    const user = users.get(String(req.query.email));
    const email = inbox.get(String(req.query.email));
    if (!user || !email?.redirectTo.startsWith(`${WEB_ORIGIN}/`)) {
      res.sendStatus(400);
      return;
    }
    if (email.used) {
      res.redirect(`${email.redirectTo}#error=access_denied&error_code=otp_expired`);
      return;
    }
    email.used = true;
    user.confirmedAt ??= new Date().toISOString();
    const session = Object.entries(createSession(user)).map(([key, value]) => [
      key,
      String(value),
    ]);
    res.redirect(
      `${email.redirectTo}#${new URLSearchParams([...session, ["type", email.type]])}`,
    );
  });

  app.post("/auth/v1/token", (req, res) => {
    const user = users.get(req.body.email);
    if (!user || user.password !== req.body.password) {
      res.status(400).json({ code: "invalid_credentials", msg: "Invalid login" });
      return;
    }
    if (!user.confirmedAt) {
      res.status(400).json({ code: "email_not_confirmed", msg: "Not confirmed" });
      return;
    }
    res.json({ ...createSession(user), user: publicUser(user) });
  });

  app.get("/auth/v1/user", (req, res) => {
    const user = signedInUser(req);
    if (!user) {
      res.status(401).json({ code: "bad_jwt", msg: "Invalid token" });
      return;
    }
    res.json(publicUser(user));
  });

  app.put("/auth/v1/user", (req, res) => {
    const user = signedInUser(req);
    if (!user) {
      res.status(401).json({ code: "bad_jwt", msg: "Invalid token" });
      return;
    }
    if (user.password === req.body.password) {
      res.status(422).json({ code: "same_password", msg: "Same password" });
      return;
    }
    user.password = req.body.password;
    res.json(publicUser(user));
  });

  app.post("/auth/v1/logout", (req, res) => {
    sessions.delete(req.get("authorization")?.replace("Bearer ", "") ?? "");
    res.sendStatus(204);
  });

  return app;
}

// A fixed folder, so files left by a run that was stopped early are cleared here.
const databaseDir = path.join(tmpdir(), "bookflow-e2e-postgres");
await rm(databaseDir, { recursive: true, force: true });

const postgres = new EmbeddedPostgres({
  databaseDir,
  port: DATABASE_PORT,
  user: "postgres",
  password: "postgres",
  persistent: false,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
  onError: () => {},
});
try {
  await postgres.initialise();
  await postgres.start();
} catch (error) {
  console.error(
    "The temporary Postgres did not start. On Windows, install the Microsoft Visual C++ Redistributable (x64).",
  );
  throw error;
}

Object.assign(process.env, {
  NODE_ENV: "production",
  PORT: String(API_PORT),
  CORS_ORIGIN: WEB_ORIGIN,
  DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${DATABASE_PORT}/postgres`,
  GUEST_TOKEN_PEPPER: randomUUID() + randomUUID(),
  SUPABASE_URL: `http://127.0.0.1:${AUTH_PORT}`,
  SUPABASE_ANON_KEY: "browser-test",
  TRUST_PROXY_HOPS: "0",
});

execFileSync(
  process.execPath,
  ["--import", "tsx", fileURLToPath(new URL("../src/db/migrate.ts", import.meta.url))],
  { stdio: "inherit" },
);

const auth = createAuthStandIn().listen(AUTH_PORT, "127.0.0.1");
await import("../src/server.js");

async function stop() {
  auth.close();
  auth.closeAllConnections();
  await postgres.stop();
}

process.once("SIGTERM", () => void stop());
process.once("SIGINT", () => void stop());
