import type { ConnectionConfig } from "pg";

export function getPgConfig(connectionString: string): ConnectionConfig {
  let hostname: string;
  try {
    hostname = new URL(connectionString).hostname;
  } catch {
    hostname = "";
  }

  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  return {
    connectionString,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  };
}
