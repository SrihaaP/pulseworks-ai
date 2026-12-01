import { z } from "zod";
import { sanitizeText } from "../utils/sanitizeText.js";

export const registerSchema = z
  .object({
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
    password: z.string().min(8).max(72),
    displayName: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .transform(sanitizeText)
      .pipe(z.string().min(2).max(60)),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
    password: z.string().min(1).max(72),
  })
  .strict();
