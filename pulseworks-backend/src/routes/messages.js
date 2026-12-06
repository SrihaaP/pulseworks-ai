import { Router } from "express";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { authenticate } from "../middleware/authenticate.js";
import { messageHistoryQuerySchema } from "../schemas/messageSchemas.js";
import { getWorkspaceMemberships } from "../services/workspaceMemberships.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

router.use(authenticate);

async function getAuthorizedWorkspaceIds(userId) {
  const user = await User.findById(userId)
    .select("_id email role")
    .lean()
    .exec();

  if (!user) {
    throw new AppError(401, "INVALID_TOKEN", "The authentication token is invalid");
  }

  const memberships = await getWorkspaceMemberships(user);
  return memberships.map((membership) => membership.workspaceId);
}

router.get("/", async (req, res) => {
  const queryResult = messageHistoryQuerySchema.safeParse(req.query);

  if (!queryResult.success) {
    throw new AppError(
      400,
      "INVALID_QUERY",
      "Message history parameters are invalid",
      queryResult.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }))
    );
  }

  const { workspaceId, limit, before } = queryResult.data;
  const workspaceIds = await getAuthorizedWorkspaceIds(req.userId);

  if (!workspaceIds.includes(workspaceId)) {
    throw new AppError(
      403,
      "WORKSPACE_FORBIDDEN",
      "You are not a member of this workspace"
    );
  }

  const filter = { workspaceId };

  if (before) {
    const cursor = await Message.findOne({ _id: before, workspaceId })
      .select("_id createdAt")
      .lean()
      .exec();

    if (!cursor) {
      throw new AppError(
        404,
        "MESSAGE_NOT_FOUND",
        "Message cursor was not found"
      );
    }

    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      {
        createdAt: cursor.createdAt,
        _id: { $lt: cursor._id },
      },
    ];
  }

  const results = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .exec();

  const hasMore = results.length > limit;
  const page = results.slice(0, limit);
  const nextCursor = hasMore
    ? page[page.length - 1]._id.toString()
    : null;

  return res.json({
    data: {
      workspaceId,
      messages: page.reverse(),
      hasMore,
      nextCursor,
    },
  });
});

export default router;
