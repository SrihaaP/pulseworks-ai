const API_URL = "http://localhost:5000/api";

export async function summarizeTask(taskId) {
  const response = await fetch(`${API_URL}/ai/summarize`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ taskId }),
  });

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