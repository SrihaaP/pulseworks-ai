
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import authRoutes from "./routes/auth.js";
import taskRoutes from "./routes/tasks.js";
import documentRoutes from "./routes/documents.js";
import projectRoutes from "./routes/projects.js";
import teamRoutes from "./routes/team.js";
import aiRoutes from "./routes/ai.js";
import activityRoutes from "./routes/activities.js";
import notificationRoutes from "./routes/notifications.js";
import messageRoutes from "./routes/messages.js";
import workspaceRoutes from "./routes/workspaces.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { AppError } from "./utils/AppError.js";

const allowedOrigins = new Set(env.CORS_ORIGINS);

const app = express();

app.use(cookieParser());

app.disable("x-powered-by");
app.use(helmet());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      return callback(
        new AppError(403, "ORIGIN_NOT_ALLOWED", "Origin is not allowed by CORS")
      );
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  })
);

app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ data: { status: "ok" } });
});

app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(_req, _res, next) {
      next(
        new AppError(429, "RATE_LIMITED", "Too many authentication attempts; try again later")
      );
    },
  }),
  authRoutes
);

app.use("/api/tasks", taskRoutes);
app.use("/api/tasks", documentRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/team", teamRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/workspaces", workspaceRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
