import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export async function summarizeTask(task) {
  if (!env.OPENROUTER_API_KEY) {
    throw new AppError(
      503,
      "AI_SERVICE_UNAVAILABLE",
      "AI summarization is not configured"
    );
  }

  const taskDetails = [
    `Title: ${task.title}`,
    `Description: ${task.description || "No description provided"}`,
    `Priority: ${task.priority}`,
    `Status: ${task.status}`,
    `Due date: ${task.dueDate || "Not specified"}`,
  ].join("\n");

  let response;

  try {
    response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "X-Title": "PulseWorks AI",
      },
      body: JSON.stringify({
        model: env.OPENROUTER_MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are a concise task-management assistant. Summarize the supplied task in clear, simple language. Include its objective, current status, priority, and due date when available. Do not invent missing information. Keep the summary under 100 words.",
          },
          {
            role: "user",
            content: `Summarize this task:\n\n${taskDetails}`,
          },
        ],
        temperature: 0.2,
        max_tokens: 180,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new AppError(
        504,
        "AI_REQUEST_TIMEOUT",
        "The AI service took too long to respond"
      );
    }

    throw new AppError(
      502,
      "AI_PROVIDER_ERROR",
      "Unable to connect to the AI service"
    );
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new AppError(
        503,
        "AI_PROVIDER_BUSY",
        "The AI service is temporarily busy. Please try again later"
      );
    }

    throw new AppError(
      502,
      "AI_PROVIDER_ERROR",
      "The AI service could not generate a summary"
    );
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "The AI service returned an invalid response"
    );
  }

  const summary = result?.choices?.[0]?.message?.content;

  if (typeof summary !== "string" || !summary.trim()) {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "The AI service returned an empty summary"
    );
  }

  return summary.trim();
}