
import { Router } from "express";
import { TeamMember } from "../models/TeamMember.js";
import { authenticate } from "../middleware/authenticate.js";
import { refreshSocketWorkspaceMemberships } from "../services/socketMemberships.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

router.use(authenticate);

// Get workspace team members
router.get("/", async (req, res) => {
  const members = await TeamMember.find({
    owner: req.userId,
  })
    .sort({ createdAt: -1 })
    .exec();

  return res.json({ data: members });
});

// Add team member
router.post("/", async (req, res) => {
  const { name, email, role = "Member" } = req.body || {};

  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 60
  ) {
    throw new AppError(400, "INVALID_MEMBER_NAME", "Member name is invalid");
  }

  if (
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    email.trim().length > 254
  ) {
    throw new AppError(400, "INVALID_EMAIL", "Email address is invalid");
  }

  if (!["Admin", "Member"].includes(role)) {
    throw new AppError(400, "INVALID_ROLE", "Team role is invalid");
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingMember = await TeamMember.findOne({
    owner: req.userId,
    email: normalizedEmail,
  }).exec();

  if (existingMember) {
    throw new AppError(409, "MEMBER_ALREADY_EXISTS", "This member is already in your workspace");
  }

  const member = await TeamMember.create({
    owner: req.userId,
    name: name.trim(),
    email: normalizedEmail,
    role,
  });

  await refreshSocketWorkspaceMemberships(req.app.get("io"));

  return res.status(201).json({ data: member });
});

// Update team member
router.patch("/:memberId", async (req, res) => {
  const { memberId } = req.params;
  const updates = req.body || {};

  if (!/^[a-f\d]{24}$/i.test(memberId)) {
    throw new AppError(400, "INVALID_IDENTIFIER", "Member ID is invalid");
  }

  const allowedFields = ["name", "email", "role"];
  const keys = Object.keys(updates);

  if (keys.length === 0 || keys.some((key) => !allowedFields.includes(key))) {
    throw new AppError(400, "INVALID_UPDATE", "Member update fields are invalid");
  }

  if (
    updates.name !== undefined &&
    (typeof updates.name !== "string" ||
      updates.name.trim().length < 2 ||
      updates.name.trim().length > 60)
  ) {
    throw new AppError(400, "INVALID_MEMBER_NAME", "Member name is invalid");
  }

  if (updates.email !== undefined) {
    if (
      typeof updates.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.email.trim()) ||
      updates.email.trim().length > 254
    ) {
      throw new AppError(400, "INVALID_EMAIL", "Email address is invalid");
    }

    updates.email = updates.email.trim().toLowerCase();
  }

  if (updates.role !== undefined && !["Admin", "Member"].includes(updates.role)) {
    throw new AppError(400, "INVALID_ROLE", "Team role is invalid");
  }

  if (updates.name !== undefined) updates.name = updates.name.trim();

  const member = await TeamMember.findOneAndUpdate(
    { _id: memberId, owner: req.userId },
    { $set: updates },
    { new: true, runValidators: true }
  ).exec();

  if (!member) {
    throw new AppError(404, "MEMBER_NOT_FOUND", "Team member was not found");
  }

  await refreshSocketWorkspaceMemberships(req.app.get("io"));

  return res.json({ data: member });
});

// Remove team member
router.delete("/:memberId", async (req, res) => {
  const { memberId } = req.params;

  if (!/^[a-f\d]{24}$/i.test(memberId)) {
    throw new AppError(400, "INVALID_IDENTIFIER", "Member ID is invalid");
  }

  const member = await TeamMember.findOneAndDelete({
    _id: memberId,
    owner: req.userId,
  }).exec();

  if (!member) {
    throw new AppError(404, "MEMBER_NOT_FOUND", "Team member was not found");
  }

  await refreshSocketWorkspaceMemberships(req.app.get("io"));

  return res.json({
    data: {
      id: memberId,
      deleted: true,
    },
  });
});

export default router;
