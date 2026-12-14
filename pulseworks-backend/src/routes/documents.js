import { Router } from "express";
import rateLimit from "express-rate-limit";
import { Task } from "../models/Task.js";
import { Document } from "../models/Document.js";
import { DocumentChunk } from "../models/DocumentChunk.js";
import { authenticate } from "../middleware/authenticate.js";
import {
  taskDocumentUpload,
  validateTaskDocument,
} from "../middleware/taskDocumentUpload.js";
import { validateBody } from "../middleware/validate.js";
import {
  askDocumentSchema,
  documentIdSchema,
} from "../schemas/documentSchemas.js";
import { taskIdSchema } from "../schemas/taskSchemas.js";
import { AppError } from "../utils/AppError.js";
import {
  askAuthorizedDocumentQuestion,
  findAuthorizedDocument,
  processTaskDocument,
} from "../services/documentService.js";

const router = Router();

router.use(authenticate);

const documentQuestionRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => req.userId,
  handler: (_req, _res, next) => {
    next(
      new AppError(
        429,
        "DOCUMENT_AI_RATE_LIMIT_EXCEEDED",
        "You have reached the document question limit. Please try again in a minute"
      )
    );
  },
});

function parseIdentifier(value, schema, code, message) {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new AppError(400, code, message);
  }

  return result.data;
}

async function findOwnedTask(taskId, owner) {
  const task = await Task.findOne({ _id: taskId, owner })
    .select("_id")
    .lean()
    .exec();

  if (!task) {
    throw new AppError(404, "TASK_NOT_FOUND", "Task was not found");
  }

  return task;
}

router.post(
  "/:taskId/documents",
  taskDocumentUpload.single("document"),
  validateTaskDocument,
  async (req, res) => {
    const taskId = parseIdentifier(
      req.params.taskId,
      taskIdSchema,
      "INVALID_IDENTIFIER",
      "The supplied task ID is invalid"
    );

    await findOwnedTask(taskId, req.userId);

    if (!req.file) {
      throw new AppError(
        400,
        "DOCUMENT_REQUIRED",
        "A PDF document is required"
      );
    }

    const document = await processTaskDocument({
      task: taskId,
      owner: req.userId,
      fileName: req.file.originalname,
      fileBuffer: req.file.buffer,
    });

    return res.status(201).json({ data: document });
  }
);

router.get("/:taskId/documents", async (req, res) => {
  const taskId = parseIdentifier(
    req.params.taskId,
    taskIdSchema,
    "INVALID_IDENTIFIER",
    "The supplied task ID is invalid"
  );

  await findOwnedTask(taskId, req.userId);

  const documents = await Document.find({
    task: taskId,
    owner: req.userId,
  })
    .select("-fileData")
    .sort({ createdAt: -1 })
    .exec();

  return res.json({ data: documents });
});

router.get("/:taskId/documents/:documentId", async (req, res) => {
  const taskId = parseIdentifier(
    req.params.taskId,
    taskIdSchema,
    "INVALID_IDENTIFIER",
    "The supplied task ID is invalid"
  );
  const documentId = parseIdentifier(
    req.params.documentId,
    documentIdSchema,
    "INVALID_IDENTIFIER",
    "The supplied document ID is invalid"
  );

  await findOwnedTask(taskId, req.userId);
  const document = await findAuthorizedDocument({
    documentId,
    taskId,
    owner: req.userId,
  });

  return res.json({ data: document });
});

router.post(
  "/:taskId/documents/:documentId/questions",
  documentQuestionRateLimiter,
  validateBody(askDocumentSchema),
  async (req, res) => {
    const taskId = parseIdentifier(
      req.params.taskId,
      taskIdSchema,
      "INVALID_IDENTIFIER",
      "The supplied task ID is invalid"
    );
    const documentId = parseIdentifier(
      req.params.documentId,
      documentIdSchema,
      "INVALID_IDENTIFIER",
      "The supplied document ID is invalid"
    );

    await findOwnedTask(taskId, req.userId);
    await findAuthorizedDocument({
      documentId,
      taskId,
      owner: req.userId,
    });

    const result = await askAuthorizedDocumentQuestion({
      question: res.locals.validatedBody.question,
      owner: req.userId,
      task: taskId,
      document: documentId,
    });

    return res.json({ data: result });
  }
);

router.delete("/:taskId/documents/:documentId", async (req, res) => {
  const taskId = parseIdentifier(
    req.params.taskId,
    taskIdSchema,
    "INVALID_IDENTIFIER",
    "The supplied task ID is invalid"
  );
  const documentId = parseIdentifier(
    req.params.documentId,
    documentIdSchema,
    "INVALID_IDENTIFIER",
    "The supplied document ID is invalid"
  );

  await findOwnedTask(taskId, req.userId);
  await findAuthorizedDocument({
    documentId,
    taskId,
    owner: req.userId,
  });

  await DocumentChunk.deleteMany({
    document: documentId,
    task: taskId,
    owner: req.userId,
  }).exec();
  await Document.deleteOne({
    _id: documentId,
    task: taskId,
    owner: req.userId,
  }).exec();

  return res.json({
    data: {
      id: documentId,
      deleted: true,
    },
  });
});

export default router;
