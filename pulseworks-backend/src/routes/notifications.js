import { Router } from "express";
import { Notification } from "../models/Notification.js";
import { User } from "../models/User.js";
import { authenticate } from "../middleware/authenticate.js";
import {
  notificationIdSchema,
  notificationQuerySchema,
} from "../schemas/notificationSchemas.js";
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

function getNotificationFilter(userId, workspaceIds) {
  return {
    recipient: userId,
    workspaceId: { $in: workspaceIds },
  };
}

router.get("/", async (req, res) => {
  const queryResult = notificationQuerySchema.safeParse(req.query);

  if (!queryResult.success) {
    throw new AppError(
      400,
      "INVALID_QUERY",
      "Notification query parameters are invalid",
      queryResult.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }))
    );
  }

  const workspaceIds = await getAuthorizedWorkspaceIds(req.userId);
  const filter = getNotificationFilter(req.userId, workspaceIds);
  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(queryResult.data.limit)
      .exec(),
    Notification.countDocuments({ ...filter, isRead: false }).exec(),
  ]);

  return res.json({
    data: {
      notifications,
      unreadCount,
    },
  });
});

router.patch("/read-all", async (req, res) => {
  const workspaceIds = await getAuthorizedWorkspaceIds(req.userId);
  const result = await Notification.updateMany(
    getNotificationFilter(req.userId, workspaceIds),
    { $set: { isRead: true } }
  ).exec();

  return res.json({
    data: {
      modifiedCount: result.modifiedCount,
      unreadCount: 0,
    },
  });
});

router.patch("/:notificationId/read", async (req, res) => {
  const idResult = notificationIdSchema.safeParse(req.params.notificationId);

  if (!idResult.success) {
    throw new AppError(
      400,
      "INVALID_IDENTIFIER",
      "The supplied notification ID is invalid"
    );
  }

  const workspaceIds = await getAuthorizedWorkspaceIds(req.userId);
  const notification = await Notification.findOneAndUpdate(
    {
      _id: idResult.data,
      ...getNotificationFilter(req.userId, workspaceIds),
    },
    { $set: { isRead: true } },
    { returnDocument: "after", runValidators: true }
  ).exec();

  if (!notification) {
    throw new AppError(
      404,
      "NOTIFICATION_NOT_FOUND",
      "Notification was not found"
    );
  }

  return res.json({ data: notification });
});

export default router;
