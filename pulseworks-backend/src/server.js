
import { createServer } from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "./config/database.js";
import { createSocketServer } from "./socket/socketServer.js";

await connectDatabase();

const server = createServer(app);
const io = createSocketServer(server);
app.set("io", io);

server.listen(env.PORT, () => {
  console.log(`PulseWorks API listening on port ${env.PORT}`);
  console.log("Socket.io server is ready");
});

let isClosing = false;

async function shutdown(signal) {
  if (isClosing) return;
  isClosing = true;

  console.log(`Received ${signal}; shutting down PulseWorks API.`);

  io.close();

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
