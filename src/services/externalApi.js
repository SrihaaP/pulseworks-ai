
import { z } from "zod";

const API_URL = "https://jsonplaceholder.typicode.com/todos";
const externalTaskSchema = z
  .object({
    userId: z.number().int().positive(),
    id: z.number().int().positive(),
    title: z.string().trim().min(1),
    completed: z.boolean(),
  })
  .strict();

export async function fetchExternalTasks() {
  const response = await fetch(API_URL, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`API request failed with status ${response.status}`);
  }

  const data = await response.json();
  const result = z.array(externalTaskSchema).safeParse(data);

  if (!result.success) {
    throw new Error("External API returned invalid task records.");
  }

  return result.data.slice(0, 10).map((item) => ({
    id: `external-${item.id}`,
    title: item.title.trim(),
    description: "Imported from JSONPlaceholder API",
    priority: "Low",
    status: item.completed ? "Completed" : "Pending",
    dueDate: "",
    assignee: "API",
  }));
}
