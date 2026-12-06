import { Router } from "express";
import { Activity } from "../models/Activity.js";
import { User } from "../models/User.js";
import { authenticate } from "../middleware/authenticate.js";
import { activityQuerySchema } from "../schemas/activitySchemas.js";
import { getWorkspaceMemberships } from "../services/workspaceMemberships.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

router.use(authenticate);

router.get("/", async (req, res) => {
  const queryResult = activityQuerySchema.safeParse(req.query);

  if (!queryResult.success) {
    throw new AppError(
      400,
      "INVALID_QUERY",
      "Activity query parameters are invalid",
      queryResult.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }))
    );
  }

  const user = await User.findById(req.userId)
    .select("_id email role")
    .lean()
    .exec();

  if (!user) {
    throw new AppError(401, "INVALID_TOKEN", "The authentication token is invalid");
  }

  const memberships = await getWorkspaceMemberships(user);
  const workspaceIds = memberships.map((membership) => membership.workspaceId);

  const activities = await Activity.find({
    workspaceId: { $in: workspaceIds },
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(queryResult.data.limit)
    .populate("actor", "displayName")
    .exec();

  return res.json({ data: activities });
});

export default router;
