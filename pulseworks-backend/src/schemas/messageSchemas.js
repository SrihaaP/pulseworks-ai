import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[\da-f]{24}$/i)
  .transform((value) => value.toLowerCase());

export const messageHistoryQuerySchema = z
  .object({
    workspaceId: objectIdSchema,
    limit: z.coerce.number().int().min(1).max(100).default(50),
    before: objectIdSchema.optional(),
  })
  .strict();

export const sendMessageSchema = z
  .object({
    workspaceId: objectIdSchema,
    text: z.string().trim().min(1).max(1000),
  })
  .strict();
