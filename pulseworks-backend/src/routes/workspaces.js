import { Router } from "express";
import { User } from "../models/User.js";
import { authenticate } from "../middleware/authenticate.js";
import { getWorkspaceMemberships } from "../services/workspaceMemberships.js";
import { AppError } from "../utils/AppError.js";

const router = Router();

router.use(authenticate);

router.get("/", async (req, res) => {
  const user = await User.findById(req.userId)
    .select("_id email role")
    .lean()
    .exec();

  if (!user) {
    throw new AppError(401, "INVALID_TOKEN", "The authentication token is invalid");
  }

  const memberships = await getWorkspaceMemberships(user);
  const workspaceIds = memberships.map(({ workspaceId }) => workspaceId);
  const owners = await User.find({ _id: { $in: workspaceIds } })
    .select("_id displayName")
    .lean()
    .exec();
  const ownerNames = new Map(
    owners.map((owner) => [owner._id.toString(), owner.displayName])
  );

  return res.json({
    data: memberships.map(({ workspaceId, role }) => ({
      id: workspaceId,
      name: ownerNames.get(workspaceId) || "Workspace",
      role,
      isPersonal: workspaceId === req.userId,
    })),
  });
});

export default router;
