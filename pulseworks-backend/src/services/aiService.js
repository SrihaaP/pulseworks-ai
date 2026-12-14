import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_EMBEDDINGS_URL =
  "https://openrouter.ai/api/v1/embeddings";

async function callOpenRouterChat({
  messages,
  temperature = 0.2,
  maxTokens = 180,
}) {
  if (!env.OPENROUTER_API_KEY) {
    throw new AppError(
      503,
      "AI_SERVICE_UNAVAILABLE",
      "The AI service is not configured"
    );
  }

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
        messages,
        temperature,
        max_tokens: maxTokens,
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
      "The AI service could not generate a response"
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

  const content = result?.choices?.[0]?.message?.content;

  if (typeof content !== "string" || !content.trim()) {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "The AI service returned an empty response"
    );
  }

  return content.trim();
}

export async function summarizeTask(task) {
  const taskDetails = [
    `Title: ${task.title}`,
    `Description: ${task.description || "No description provided"}`,
    `Priority: ${task.priority}`,
    `Status: ${task.status}`,
    `Due date: ${task.dueDate || "Not specified"}`,
  ].join("\n");

  return callOpenRouterChat({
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
  });
}

async function callEmbeddingApi(input) {
  if (!env.OPENROUTER_API_KEY) {
    throw new AppError(
      503,
      "AI_SERVICE_UNAVAILABLE",
      "Embedding generation is not configured"
    );
  }

  let response;

  try {
    response = await fetch(OPENROUTER_EMBEDDINGS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "X-Title": "PulseWorks AI",
      },
      body: JSON.stringify({
        model: env.OPENROUTER_EMBEDDING_MODEL,
        input,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new AppError(
        504,
        "AI_REQUEST_TIMEOUT",
        "The embedding service took too long to respond"
      );
    }

    throw new AppError(
      502,
      "AI_PROVIDER_ERROR",
      "Unable to connect to the embedding service"
    );
  }

  if (!response.ok) {
    throw new AppError(
      response.status === 429 ? 503 : 502,
      response.status === 429 ? "AI_PROVIDER_BUSY" : "AI_PROVIDER_ERROR",
      response.status === 429
        ? "The embedding service is temporarily busy"
        : "The embedding service could not generate embeddings"
    );
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "The embedding service returned an invalid response"
    );
  }

  const embeddingData = result?.data;

  if (!Array.isArray(embeddingData)) {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "The embedding service returned an invalid response"
    );
  }

  const embeddings = embeddingData
    .map((item) => item.embedding)
    .filter((embedding) => Array.isArray(embedding));

  if (!embeddings || embeddings.length !== input.length) {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "The embedding service returned an incomplete result"
    );
  }

  for (const embedding of embeddings) {
    if (
      embedding.length !== env.EMBEDDING_DIMENSIONS ||
      embedding.some((value) => typeof value !== "number")
    ) {
      throw new AppError(
        502,
        "AI_INVALID_RESPONSE",
        "The embedding service returned invalid vectors"
      );
    }
  }

  return embeddings;
}

export async function generateEmbeddings(texts) {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  return callEmbeddingApi(texts);
}

export async function generateEmbedding(text) {
  const [embedding] = await callEmbeddingApi([text]);
  return embedding;
}

export async function answerDocumentQuestion({ question, chunks }) {
  const context = chunks
    .map(
      (chunk, index) =>
        `[${index + 1}] ${chunk.documentName}, page ${chunk.pageNumber}\n${chunk.text}`
    )
    .join("\n\n");

  return callOpenRouterChat({
    messages: [
      {
        role: "system",
        content:
          "You answer questions strictly from the supplied document context. Use only the context to answer. If the context does not contain the answer, say that it does not contain enough information. Cite supporting facts with the supplied [number] citations. Do not invent facts or sources.",
      },
      {
        role: "user",
        content: `Question: ${question}\n\nDocument context:\n${context}`,
      },
    ],
    temperature: 0.1,
    maxTokens: 500,
  });
}