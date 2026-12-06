import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { sendMessageSchema } from "../schemas/messageSchemas.js";
import { AppError } from "../utils/AppError.js";
import { getWorkspaceMemberships } from "./workspaceMemberships.js";

export async function createWorkspaceMessage(io, socketData, input) {
  const parsedInput = sendMessageSchema.safeParse(input);

  if (!parsedInput.success) {
    throw new AppError(
      400,
      "INVALID_MESSAGE",
      "Message text or workspace is invalid",
      parsedInput.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }))
    );
  }

  const { workspaceId, text } = parsedInput.data;
  const user = await User.findById(socketData.user?.id)
    .select("_id email displayName role")
    .lean()
    .exec();

  if (!user) {
    throw new AppError(
      401,
      "AUTHENTICATION_REQUIRED",
      "An authenticated user is required to send messages"
    );
  }

  const memberships = await getWorkspaceMemberships(user);
  const isWorkspaceMember = memberships.some(
    (membership) => membership.workspaceId === workspaceId
  );

  if (!isWorkspaceMember) {
    throw new AppError(
      403,
      "WORKSPACE_FORBIDDEN",
      "You are not a member of this workspace"
    );
  }

  if (!user.displayName) {
    throw new AppError(
      401,
      "AUTHENTICATION_REQUIRED",
      "An authenticated user is required to send messages"
    );
  }

  const message = await Message.create({
    workspaceId,
    senderId: user._id,
    senderName: user.displayName,
    text,
  });
  const serializedMessage = message.toJSON();

  io.to(`workspace:${workspaceId}`).emit(
    "workspace:message",
    serializedMessage
  );

  return serializedMessage;
}
