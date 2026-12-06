
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { env } from "../config/env.js";
import { getWorkspaceMemberships } from "../services/workspaceMemberships.js";
import { createWorkspaceMessage } from "../services/workspaceMessages.js";
import { AppError } from "../utils/AppError.js";

function getCookieToken(cookieHeader = "") {
  const tokenCookie = cookieHeader
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("token="));

  if (!tokenCookie) return null;

  try {
    return decodeURIComponent(tokenCookie.slice(6));
  } catch {
    return null;
  }
}

export function isAllowedSocketOrigin(origin) {
  return typeof origin === "string" && env.CORS_ORIGINS.includes(origin);
}

export async function authenticateSocket(socket, next) {
  try {
    if (!isAllowedSocketOrigin(socket.handshake.headers.origin)) {
      return next(new Error("Origin is not allowed"));
    }

    const token = getCookieToken(socket.handshake.headers.cookie);

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const payload = jwt.verify(token, env.JWT_SECRET, {
      issuer: "pulseworks-backend",
    });

    if (
      typeof payload !== "object" ||
      typeof payload.sub !== "string"
    ) {
      return next(new Error("Invalid authentication token"));
    }

    const user = await User.findById(payload.sub)
      .select("_id email displayName role")
      .lean()
      .exec();

    if (!user) {
      return next(new Error("User account not found"));
    }

    socket.data.user = {
      id: user._id.toString(),
      email: user.email,
      displayName: user.displayName,
      role: user.role || "Member",
    };

    socket.data.memberships = await getWorkspaceMemberships(user);

    return next();
  } catch {
    return next(new Error("Authentication failed"));
  }
}

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGINS,
      credentials: true,
      methods: ["GET", "POST"],
    },
  });

  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    socket.join(`user:${socket.data.user.id}`);

    for (const membership of socket.data.memberships) {
      socket.join(`workspace:${membership.workspaceId}`);
    }

    socket.on("workspace:message:send", async (input, acknowledge) => {
      try {
        const message = await createWorkspaceMessage(io, socket.data, input);
        acknowledge?.({ data: message });
      } catch (error) {
        if (error instanceof AppError) {
          acknowledge?.({
            error: {
              code: error.code,
              message: error.message,
            },
          });
          return;
        }

        console.error(
          "Workspace message failed:",
          error?.name || "UnknownError"
        );
        acknowledge?.({
          error: {
            code: "MESSAGE_SEND_FAILED",
            message: "Unable to send the workspace message",
          },
        });
      }
    });

    console.log(`Authenticated socket connected: ${socket.data.user.id}`);

    socket.on("disconnect", () => {
      console.log(`Socket disconnected: ${socket.data.user.id}`);
    });
  });

  return io;
}
