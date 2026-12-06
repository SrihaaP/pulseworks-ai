import { User } from "../models/User.js";
import { getWorkspaceMemberships } from "./workspaceMemberships.js";

export async function refreshSocketWorkspaceMemberships(io) {
  const sockets = await io.fetchSockets();
  const connectedUserIds = sockets
    .map((socket) => socket.data.user?.id)
    .filter(Boolean);

  if (connectedUserIds.length === 0) return;

  const users = await User.find({ _id: { $in: connectedUserIds } })
    .select("_id email role")
    .lean()
    .exec();
  const usersById = new Map(
    users.map((user) => [user._id.toString(), user])
  );
  const membershipCache = new Map();

  for (const socket of sockets) {
    const userId = socket.data.user?.id;
    const user = usersById.get(userId);

    if (!user) {
      await socket.disconnect(true);
      continue;
    }

    let memberships = membershipCache.get(userId);
    if (!memberships) {
      memberships = await getWorkspaceMemberships(user);
      membershipCache.set(userId, memberships);
    }

    const authorizedRooms = new Set(
      memberships.map(({ workspaceId }) => `workspace:${workspaceId}`)
    );
    const currentWorkspaceRooms = [...socket.rooms].filter((room) =>
      room.startsWith("workspace:")
    );

    await Promise.all(
      currentWorkspaceRooms
        .filter((room) => !authorizedRooms.has(room))
        .map((room) => socket.leave(room))
    );
    await Promise.all(
      [...authorizedRooms]
        .filter((room) => !socket.rooms.has(room))
        .map((room) => socket.join(room))
    );
  }
}
