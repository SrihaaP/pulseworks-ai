import { Activity } from "../models/Activity.js";
import { createWorkspaceNotifications } from "./notifications.js";

export async function createTaskActivity(
  io,
  { actorId, activityType, description, task }
) {
  const activity = await Activity.create({
    actor: actorId,
    workspaceId: task.owner,
    activityType,
    description,
    relatedTaskId: task._id,
  });

  await activity.populate("actor", "displayName");
  await createWorkspaceNotifications(io, activity);

  io.to(`workspace:${task.owner.toString()}`).emit(
    "activity",
    activity.toJSON()
  );

  return activity;
}
