import { z } from "zod";

export const documentIdSchema = z
  .string()
  .regex(/^[\da-f]{24}$/i, "Document ID is invalid");

export const askDocumentSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(3, "Question must be at least 3 characters")
      .max(1000, "Question cannot exceed 1000 characters"),
  })
  .strict();
