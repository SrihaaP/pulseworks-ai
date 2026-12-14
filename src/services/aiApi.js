const API_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

async function parseResponse(response) {
  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("Invalid response received from the server.");
  }

  if (!response.ok) {
    throw new Error(
      result?.error?.message ||
        result?.message ||
        `API request failed: ${response.status}`
    );
  }

  return result.data;
}

export async function summarizeTask(taskId) {
  const response = await fetch(`${API_URL}/ai/summarize`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ taskId }),
  });

  return parseResponse(response);
}

export async function listTaskDocuments(taskId) {
  const response = await fetch(`${API_URL}/tasks/${taskId}/documents`, {
    credentials: "include",
  });

  return parseResponse(response);
}

export async function uploadTaskDocument(taskId, file) {
  const formData = new FormData();
  formData.append("document", file);

  const response = await fetch(`${API_URL}/tasks/${taskId}/documents`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  return parseResponse(response);
}

export async function askDocumentQuestion(taskId, documentId, question) {
  const response = await fetch(
    `${API_URL}/tasks/${taskId}/documents/${documentId}/questions`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ question }),
    }
  );

  return parseResponse(response);
}