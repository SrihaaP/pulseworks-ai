import { TeamMember } from "../models/TeamMember.js";

export async function getWorkspaceMemberships(user) {
  const invitedWorkspaces = await TeamMember.find({
    email: user.email.toLowerCase(),
  })
    .select("owner role")
    .lean()
    .exec();

  const memberships = [
    {
      workspaceId: user._id.toString(),
      role: user.role || "Member",
    },
    ...invitedWorkspaces.map((member) => ({
      workspaceId: member.owner.toString(),
      role: member.role,
    })),
  ];

  return [
    ...new Map(
      memberships.map((membership) => [
        membership.workspaceId,
        membership,
      ])
    ).values(),
  ];
}
