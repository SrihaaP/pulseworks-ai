
import { Router } from "express";
import { Task } from "../models/Task.js";
import { authenticate } from "../middleware/authenticate.js";
import { validateBody } from "../middleware/validate.js";
import {
  taskImageUpload,
  validateTaskImage,
} from "../middleware/taskImageUpload.js";
import {
  createTaskSchema,
  taskIdSchema,
  updateTaskSchema,
} from "../schemas/taskSchemas.js";
import { AppError } from "../utils/AppError.js";
import { normalizeTaskTitle } from "../utils/sanitizeText.js";
import { uploadTaskImage } from "../services/cloudinary.js";
import { createTaskActivity } from "../services/taskActivity.js";

const router = Router();

router.use(authenticate);

function parseTaskId(value) {
  const result = taskIdSchema.safeParse(value);

  if (!result.success) {
    throw new AppError(
      400,
      "INVALID_IDENTIFIER",
      "The supplied task ID is invalid"
    );
  }

  return result.data;
}

function getSocketServer(req) {
  const io = req.app.get("io");

  if (!io) {
    throw new AppError(
      503,
      "ACTIVITY_SERVICE_UNAVAILABLE",
      "Task activity service is unavailable"
    );
  }

  return io;
}

// Admin can view all tasks; Member can view only their own tasks.
router.get("/", async (req, res) => {
  const filter = req.userRole === "Admin"
    ? {}
    : { owner: req.userId };

  if (req.query.status !== undefined) {
    const statusResult = createTaskSchema.shape.status.safeParse(
      req.query.status
    );

    if (!statusResult.success) {
      throw new AppError(400, "INVALID_FILTER", "Task status filter is invalid");
    }

    filter.status = statusResult.data;
  }

  const tasks = await Task.find(filter)
    .sort({ createdAt: -1 })
    .exec();

  return res.json({ data: tasks });
});

// Both Admin and Member can create tasks.
router.post(
  "/",
  taskImageUpload.single("attachment"),
  validateTaskImage,
  validateBody(createTaskSchema),
  async (req, res) => {
    const taskData = res.locals.validatedBody;
    const attachmentUrl = req.file
      ? await uploadTaskImage(req.file.buffer)
      : "";
    const io = getSocketServer(req);

    const task = await Task.create({
      ...taskData,
      owner: req.userId,
      normalizedTitle: normalizeTaskTitle(taskData.title),
      attachmentUrl,
    });

    await createTaskActivity(io, {
      actorId: req.userId,
      activityType: "task.created",
      description: `Created task "${task.title}".`,
      task,
    });

    return res.status(201).json({ data: task });
  }
);

// Admin can view any task; Member can view only their own.
router.get("/:taskId", async (req, res) => {
  const taskId = parseTaskId(req.params.taskId);

  const filter = req.userRole === "Admin"
    ? { _id: taskId }
    : { _id: taskId, owner: req.userId };

  const task = await Task.findOne(filter).exec();

  if (!task) {
    throw new AppError(404, "TASK_NOT_FOUND", "Task was not found");
  }

  return res.json({ data: task });
});

function validateTaskUpdate(req, res, next) {
  if (req.file && Object.keys(req.body).length === 0) {
    res.locals.validatedBody = {};
    return next();
  }

  return validateBody(updateTaskSchema)(req, res, next);
}

// Admin can update any task; Member can update only their own.
router.patch(
  "/:taskId",
  taskImageUpload.single("attachment"),
  validateTaskImage,
  validateTaskUpdate,
  async (req, res) => {
    const taskId = parseTaskId(req.params.taskId);
    const updates = res.locals.validatedBody;

    const filter = req.userRole === "Admin"
      ? { _id: taskId }
      : { _id: taskId, owner: req.userId };

    const task = await Task.findOne(filter).exec();

    if (!task) {
      throw new AppError(404, "TASK_NOT_FOUND", "Task was not found");
    }

    const io = getSocketServer(req);

    if (req.file) {
      updates.attachmentUrl = await uploadTaskImage(req.file.buffer);
    }

    task.set({
      ...updates,
      ...(updates.title
        ? { normalizedTitle: normalizeTaskTitle(updates.title) }
        : {}),
    });

    await task.save();

    await createTaskActivity(io, {
      actorId: req.userId,
      activityType: "task.updated",
      description: `Updated task "${task.title}".`,
      task,
    });

    return res.json({ data: task });
  }
);

// Admin can delete any task; Member can delete only their own.
router.delete("/:taskId", async (req, res) => {
  const taskId = parseTaskId(req.params.taskId);

  const filter = req.userRole === "Admin"
    ? { _id: taskId }
    : { _id: taskId, owner: req.userId };

  const task = await Task.findOne(filter).exec();

  if (!task) {
    throw new AppError(404, "TASK_NOT_FOUND", "Task was not found");
  }

  const io = getSocketServer(req);
  await task.deleteOne();

  await createTaskActivity(io, {
    actorId: req.userId,
    activityType: "task.deleted",
    description: `Deleted task "${task.title}".`,
    task,
  });

  return res.json({
    data: {
      id: taskId,
      deleted: true,
    },
  });
});

export default router;
