import { z } from "zod";

export const notificationQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export const notificationIdSchema = z
  .string()
  .regex(/^[\da-f]{24}$/i, "Notification ID is invalid");
