import { Router } from "express";
import rateLimit from "express-rate-limit";
import { Task } from "../models/Task.js";
import { authenticate } from "../middleware/authenticate.js";
import { validateBody } from "../middleware/validate.js";
import { summarizeTaskSchema } from "../schemas/aiSchemas.js";
import { summarizeTask } from "../services/aiService.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => req.userId,
  handler: (_req, _res, next) => {
    next(
      new AppError(
        429,
        "AI_RATE_LIMIT_EXCEEDED",
        "You have reached the AI summary limit. Please try again in a minute"
      )
    );
  },
});

router.use(authenticate);

router.post(
  "/summarize",
  aiRateLimiter,
  validateBody(summarizeTaskSchema),
  async (req, res, next) => {
    try {
      const { taskId } = res.locals.validatedBody;

      const taskFilter = { _id: taskId };

      if (req.userRole !== "Admin") {
        taskFilter.owner = req.userId;
      }

      const task = await Task.findOne(taskFilter)
        .select("title description priority status dueDate")
        .lean()
        .exec();

      if (!task) {
        throw new AppError(404, "TASK_NOT_FOUND", "Task not found");
      }

      const summary = await summarizeTask(task);

      return res.status(200).json({
        data: { summary },
      });
    } catch (error) {
      return next(error);
    }
  }
);

export default router;