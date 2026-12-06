import { Notification } from "../models/Notification.js";
import { TeamMember } from "../models/TeamMember.js";
import { User } from "../models/User.js";

export async function createWorkspaceNotifications(io, activity) {
  const workspaceId = activity.workspaceId.toString();
  const [workspaceOwner, teamMembers] = await Promise.all([
    User.findById(workspaceId).select("_id").lean().exec(),
    TeamMember.find({ owner: workspaceId }).select("email").lean().exec(),
  ]);

  const memberEmails = [
    ...new Set(teamMembers.map((member) => member.email.toLowerCase())),
  ];
  const teamUsers = memberEmails.length
    ? await User.find({ email: { $in: memberEmails } })
        .select("_id")
        .lean()
        .exec()
    : [];

  const recipients = new Map();

  if (workspaceOwner) {
    recipients.set(workspaceOwner._id.toString(), workspaceOwner._id);
  }

  for (const user of teamUsers) {
    recipients.set(user._id.toString(), user._id);
  }

  if (recipients.size === 0) {
    return [];
  }

  const actorId = activity.actor?._id || activity.actor;
  const actorName = activity.actor?.displayName || "A workspace member";
  const notifications = await Notification.insertMany(
    [...recipients.entries()].map(([recipientId]) => ({
      recipient: recipientId,
      workspaceId,
      actor: actorId,
      type: activity.activityType,
      message: `${actorName}: ${activity.description}`,
      relatedActivityId: activity._id,
    }))
  );

  for (const notification of notifications) {
    io.to(`user:${notification.recipient.toString()}`).emit(
      "notification",
      notification.toJSON()
    );
  }

  return notifications;
}
