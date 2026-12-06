
import { Router } from "express";
import { Project } from "../models/Project.js";
import { authenticate } from "../middleware/authenticate.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

router.use(authenticate);

// Get logged-in user's projects
router.get("/", async (req, res) => {
  const projects = await Project.find({
    owner: req.userId,
  })
    .sort({ createdAt: -1 })
    .exec();

  return res.json({ data: projects });
});

// Create project
router.post("/", async (req, res) => {
  const { name, description = "", status = "Planning" } = req.body || {};

  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 100
  ) {
    throw new AppError(400, "INVALID_PROJECT_NAME", "Project name must contain 2 to 100 characters");
  }

  if (
    typeof description !== "string" ||
    description.length > 500
  ) {
    throw new AppError(400, "INVALID_DESCRIPTION", "Project description is invalid");
  }

  if (!["Planning", "In Progress", "Completed"].includes(status)) {
    throw new AppError(400, "INVALID_PROJECT_STATUS", "Project status is invalid");
  }

  const project = await Project.create({
    owner: req.userId,
    name: name.trim(),
    description: description.trim(),
    status,
  });

  return res.status(201).json({ data: project });
});

// Update project
router.patch("/:projectId", async (req, res) => {
  const { projectId } = req.params;
  const updates = req.body || {};

  if (!/^[a-f\d]{24}$/i.test(projectId)) {
    throw new AppError(400, "INVALID_IDENTIFIER", "Project ID is invalid");
  }

  const allowedFields = ["name", "description", "status"];
  const keys = Object.keys(updates);

  if (keys.length === 0 || keys.some((key) => !allowedFields.includes(key))) {
    throw new AppError(400, "INVALID_UPDATE", "Project update fields are invalid");
  }

  if (
    updates.name !== undefined &&
    (typeof updates.name !== "string" ||
      updates.name.trim().length < 2 ||
      updates.name.trim().length > 100)
  ) {
    throw new AppError(400, "INVALID_PROJECT_NAME", "Project name is invalid");
  }

  if (
    updates.description !== undefined &&
    (typeof updates.description !== "string" || updates.description.length > 500)
  ) {
    throw new AppError(400, "INVALID_DESCRIPTION", "Project description is invalid");
  }

  if (
    updates.status !== undefined &&
    !["Planning", "In Progress", "Completed"].includes(updates.status)
  ) {
    throw new AppError(400, "INVALID_PROJECT_STATUS", "Project status is invalid");
  }

  if (updates.name !== undefined) updates.name = updates.name.trim();
  if (updates.description !== undefined) updates.description = updates.description.trim();

  const project = await Project.findOneAndUpdate(
    { _id: projectId, owner: req.userId },
    { $set: updates },
    { new: true, runValidators: true }
  ).exec();

  if (!project) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project was not found");
  }

  return res.json({ data: project });
});

// Delete project
router.delete("/:projectId", async (req, res) => {
  const { projectId } = req.params;

  if (!/^[a-f\d]{24}$/i.test(projectId)) {
    throw new AppError(400, "INVALID_IDENTIFIER", "Project ID is invalid");
  }

  const project = await Project.findOneAndDelete({
    _id: projectId,
    owner: req.userId,
  }).exec();

  if (!project) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project was not found");
  }

  return res.json({
    data: {
      id: projectId,
      deleted: true,
    },
  });
});

export default router;
