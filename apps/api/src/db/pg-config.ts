import type { ConnectionConfig } from "pg";

export function getPgConfig(
  connectionString: string,
  env: Record<string, string | undefined> = process.env,
): ConnectionConfig {
  let hostname: string;
  try {
    hostname = new URL(connectionString).hostname;
  } catch {
    hostname = "";
  }

  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  // Hosts often store multi-line values with escaped line breaks.
  const ca = env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  return {
    connectionString,
    // Without the CA the connection is encrypted, but the server is not verified.
    ssl: isLocal
      ? undefined
      : ca
        ? { ca, rejectUnauthorized: true }
        : { rejectUnauthorized: false },
  };
}
