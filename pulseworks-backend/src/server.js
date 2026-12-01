import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";

await connectDatabase();

const server = app.listen(env.PORT, () => {
  console.log(`PulseWorks API listening on port ${env.PORT}`);
});

let isClosing = false;

async function shutdown(signal) {
  if (isClosing) return;
  isClosing = true;
  console.log(`Received ${signal}; shutting down PulseWorks API.`);

  server.close(async (error) => {
    if (error) {
      console.error("HTTP server shutdown failed:", error.name);
      process.exitCode = 1;
    }

    try {
      await disconnectDatabase();
    } catch (disconnectError) {
      console.error("MongoDB shutdown failed:", disconnectError.name);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
