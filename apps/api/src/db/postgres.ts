import pg from "pg";
import { AppError } from "../errors.js";
import { getPgConfig } from "./pg-config.js";

let pool: pg.Pool | null = null;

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
    pool = new pg.Pool(getPgConfig(connectionString));
  }

  return pool;
}
