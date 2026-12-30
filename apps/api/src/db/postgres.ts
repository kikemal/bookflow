import pg from "pg";
import { AppError } from "../errors.js";
import { getPgConfig } from "./pg-config.js";

let pool: pg.Pool | null = null;

/** Without a listener, a dropped connection would stop the whole process. */
function onConnectionError(error: Error) {
  console.error(
    JSON.stringify({
      level: "error",
      time: new Date().toISOString(),
      message: `Database connection lost: ${error.message}`,
    }),
  );
}

export function getPool(): pg.Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new AppError(
      503,
      "DATABASE_NOT_CONFIGURED",
      "The database is not configured on the server.",
    );
  }

  if (!pool) {
    pool = new pg.Pool({
      ...getPgConfig(connectionString),
      connectionTimeoutMillis: 10_000,
    });
    // Idle connections report to the pool, and ones in use report to the client.
    pool.on("error", onConnectionError);
    pool.on("connect", (client) => client.on("error", () => {}));
  }

  return pool;
}

export async function closePool() {
  const current = pool;
  pool = null;
  await current?.end();
}

export async function inTransaction<T>(
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  let broken = false;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    // If this fails the connection is gone. Report the original error, not this one.
    await client.query("ROLLBACK").catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}
