type Env = Record<string, string | undefined>;

const required = [
  "CORS_ORIGIN",
  "DATABASE_URL",
  "GUEST_TOKEN_PEPPER",
  "SUPABASE_ANON_KEY",
  "SUPABASE_URL",
];

function isPlaceholder(value: string) {
  return value.includes("your-") || value.startsWith("replace-with-");
}

function isOrigin(value: string) {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

/**
 * Stops a production start with missing settings, instead of failing on the first
 * request. Messages name the setting and never include its value.
 */
export function assertProductionConfig(env: Env = process.env) {
  if (env.NODE_ENV !== "production") {
    return;
  }
  const problems = required
    .filter((name) => !env[name] || isPlaceholder(env[name]))
    .map((name) => `${name} is missing or still a placeholder.`);
  if (env.CORS_ORIGIN && !isOrigin(env.CORS_ORIGIN)) {
    problems.push(
      "CORS_ORIGIN must be an origin such as https://example.com, without a trailing slash.",
    );
  }
  if (env.GUEST_TOKEN_PEPPER && env.GUEST_TOKEN_PEPPER.length < 32) {
    problems.push("GUEST_TOKEN_PEPPER must have at least 32 characters.");
  }
  if (problems.length) {
    throw new Error(`Invalid production configuration:\n- ${problems.join("\n- ")}`);
  }
}

/**
 * How many proxies in front of the API add to X-Forwarded-For. Rate limits use the
 * client IP, so too low groups all visitors together and too high lets them fake it.
 */
export function getTrustProxyHops(env: Env = process.env) {
  const hops = Number(env.TRUST_PROXY_HOPS || 0);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error("TRUST_PROXY_HOPS must be a whole number from 0 to 10.");
  }
  return hops;
}
