import "dotenv/config";
import { createApp } from "./app.js";
import { assertProductionConfig } from "./config.js";
import { closePool } from "./db/postgres.js";

assertProductionConfig();

const port = Number(process.env.PORT ?? 4000);
const server = createApp().listen(port, (error) => {
  if (error) {
    throw error;
  }
  console.log(`BookFlow API listening on port ${port}`);
});

/** Hosts send SIGTERM before a restart. Finish open requests first. */
function shutDown() {
  server.close(() => void closePool());
  server.closeIdleConnections();
}

process.once("SIGTERM", shutDown);
process.once("SIGINT", shutDown);
