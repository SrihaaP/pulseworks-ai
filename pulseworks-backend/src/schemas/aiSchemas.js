import { z } from "zod";

export const summarizeTaskSchema = z
  .object({
    taskId: z
      .string()
      .regex(/^[\da-f]{24}$/i, "Task ID is invalid"),
  })
  .strict();