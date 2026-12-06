
import { z } from "zod";

const API_URL = "http://localhost:5000/api";
const EXTERNAL_API_URL = "https://jsonplaceholder.typicode.com/todos";

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid response received from the server.");
  }

  if (!response.ok) {
    throw new Error(
      data?.error?.message || `API request failed: ${response.status}`
    );
  }

  return data.data;
}

// Authentication
export async function loginUser(email, password) {
  return apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function registerUser(email, password, displayName) {
  return apiRequest("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, displayName }),
  });
}

export async function getCurrentUser() {
  return apiRequest("/auth/me");
}

export async function logoutUser() {
  return apiRequest("/auth/logout", {
    method: "POST",
  });
}

// Tasks
export async function fetchTasks() {
  return apiRequest("/tasks");
}

export async function createTask(task) {
  return apiRequest("/tasks", {
    method: "POST",
    body: JSON.stringify(task),
  });
}

export async function updateTask(taskId, updates) {
  return apiRequest(`/tasks/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function deleteTask(taskId) {
  return apiRequest(`/tasks/${taskId}`, {
    method: "DELETE",
  });
}

export async function fetchActivities() {
  return apiRequest("/activities");
}

export async function fetchWorkspaceMessages(
  workspaceId,
  { limit = 50, before } = {}
) {
  const query = new URLSearchParams({
    workspaceId,
    limit: String(limit),
  });

  if (before) {
    query.set("before", before);
  }

  return apiRequest(`/messages?${query.toString()}`);
}

export async function fetchWorkspaces() {
  return apiRequest("/workspaces");
}

export async function fetchNotifications() {
  return apiRequest("/notifications");
}

export async function markNotificationRead(notificationId) {
  return apiRequest(`/notifications/${notificationId}/read`, {
    method: "PATCH",
  });
}

export async function markAllNotificationsRead() {
  return apiRequest("/notifications/read-all", {
    method: "PATCH",
  });
}

// AI Task Auto-Summarizer
export async function summarizeTask(taskId) {
  return apiRequest("/ai/summarize", {
    method: "POST",
    body: JSON.stringify({ taskId }),
  });
}

// Projects
export async function fetchProjects() {
  return apiRequest("/projects");
}

export async function createProject(project) {
  return apiRequest("/projects", {
    method: "POST",
    body: JSON.stringify(project),
  });
}

export async function updateProject(projectId, updates) {
  return apiRequest(`/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function deleteProject(projectId) {
  return apiRequest(`/projects/${projectId}`, {
    method: "DELETE",
  });
}

// Team
export async function fetchTeamMembers() {
  return apiRequest("/team");
}

export async function addTeamMember(member) {
  return apiRequest("/team", {
    method: "POST",
    body: JSON.stringify(member),
  });
}

export async function updateTeamMember(memberId, updates) {
  return apiRequest(`/team/${memberId}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function removeTeamMember(memberId) {
  return apiRequest(`/team/${memberId}`, {
    method: "DELETE",
  });
}

// External Tasks
const externalTaskSchema = z
  .object({
    userId: z.number().int().positive(),
    id: z.number().int().positive(),
    title: z.string().trim().min(1),
    completed: z.boolean(),
  })
  .strict();

export async function fetchExternalTasks() {
  const response = await fetch(EXTERNAL_API_URL, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`External API request failed: ${response.status}`);
  }

  const data = await response.json();
  const result = z.array(externalTaskSchema).safeParse(data);

  if (!result.success) {
    throw new Error("External API returned invalid task records.");
  }

  return result.data.slice(0, 10).map((item) => ({
    id: `external-${item.id}`,
    title: item.title,
    description: "Imported from JSONPlaceholder API",
    priority: "Low",
    status: item.completed ? "Completed" : "Pending",
    dueDate: "",
    assignee: "API",
  }));
}
