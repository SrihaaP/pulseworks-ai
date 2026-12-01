import { z } from "zod";
import { sanitizeText } from "../utils/sanitizeText.js";

const taskTitleSchema = z
  .string()
  .trim()
  .min(3)
  .max(80)
  .transform(sanitizeText)
  .pipe(z.string().min(3).max(80));

const taskDescriptionSchema = z
  .string()
  .trim()
  .max(300)
  .transform(sanitizeText)
  .pipe(z.string().max(300));

const dueDateSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (value === "") return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }, "Due date must be a valid YYYY-MM-DD date");

export const createTaskSchema = z
  .object({
    title: taskTitleSchema,
    description: taskDescriptionSchema.default(""),
    priority: z.enum(["Low", "Medium", "High"]).default("Medium"),
    status: z.enum(["Pending", "In Progress", "Completed"]).default("Pending"),
    dueDate: dueDateSchema.default(""),
  })
  .strict();

export const updateTaskSchema = createTaskSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one task field must be provided",
  });

export const taskIdSchema = z.string().regex(/^[\da-f]{24}$/i, "Task ID is invalid");
