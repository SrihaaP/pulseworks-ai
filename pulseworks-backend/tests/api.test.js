import assert from "node:assert/strict";
import { afterAll, beforeAll, jest, test } from "@jest/globals";
import { Writable } from "node:stream";
import request from "supertest";
import { v2 as cloudinary } from "cloudinary";
import { MongoMemoryServer } from "mongodb-memory-server";

let app;
let connectDatabase;
let disconnectDatabase;
let User;
let Task;
let Document;
let DocumentChunk;
let Activity;
let Notification;
let Message;
let TeamMember;
let createWorkspaceMessage;
let refreshSocketWorkspaceMemberships;
let isAllowedSocketOrigin;
let authenticateSocket;
let ownerCookie;
let ownerId;
let taskId;
let mongoServer;
const activityEvents = [];
const activityPersistenceChecks = [];
const notificationEvents = [];
const notificationPersistenceChecks = [];
const messageEvents = [];
const messagePersistenceChecks = [];

const cloudinaryOriginalUpload = cloudinary.uploader.upload_stream;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    instance: {
      launchTimeout: 60000,
    },
  });

  process.env.NODE_ENV = "test";
  process.env.PORT = "4000";
  process.env.MONGODB_URI = mongoServer.getUri();
  process.env.JWT_SECRET = "test-secret-key-that-is-at-least-32-characters";
  process.env.JWT_EXPIRES_IN = "1d";
  process.env.CORS_ORIGINS = "http://localhost:5173";

  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-api-key";
  process.env.CLOUDINARY_API_SECRET = "test-api-secret";

  process.env.OPENROUTER_API_KEY = "test-openrouter-key";
  process.env.OPENROUTER_MODEL = "openrouter/free";
  process.env.OPENROUTER_EMBEDDING_MODEL =
    "openai/text-embedding-3-small";
  process.env.EMBEDDING_DIMENSIONS = "64";
  process.env.ATLAS_VECTOR_INDEX = "document_chunk_vector_index";

  const appModule = await import("../src/app.js");
  const databaseModule = await import("../src/config/database.js");
  const userModule = await import("../src/models/User.js");
  const taskModule = await import("../src/models/Task.js");
  const documentModule = await import("../src/models/Document.js");
  const documentChunkModule = await import(
    "../src/models/DocumentChunk.js"
  );
  const activityModule = await import("../src/models/Activity.js");
  const notificationModule = await import("../src/models/Notification.js");
  const messageModule = await import("../src/models/Message.js");
  const teamMemberModule = await import("../src/models/TeamMember.js");
  const workspaceMessagesModule = await import(
    "../src/services/workspaceMessages.js"
  );
  const socketMembershipsModule = await import(
    "../src/services/socketMemberships.js"
  );
  const socketServerModule = await import("../src/socket/socketServer.js");

  app = appModule.default;
  connectDatabase = databaseModule.connectDatabase;
  disconnectDatabase = databaseModule.disconnectDatabase;
  User = userModule.User;
  Task = taskModule.Task;
  Document = documentModule.Document;
  DocumentChunk = documentChunkModule.DocumentChunk;
  Activity = activityModule.Activity;
  Notification = notificationModule.Notification;
  Message = messageModule.Message;
  TeamMember = teamMemberModule.TeamMember;
  createWorkspaceMessage = workspaceMessagesModule.createWorkspaceMessage;
  refreshSocketWorkspaceMemberships =
    socketMembershipsModule.refreshSocketWorkspaceMemberships;
  isAllowedSocketOrigin = socketServerModule.isAllowedSocketOrigin;
  authenticateSocket = socketServerModule.authenticateSocket;

  app.set("io", {
    to(room) {
      return {
        emit(event, payload) {
          if (event === "activity") {
            activityEvents.push({ room, event, payload });
            activityPersistenceChecks.push(
              Activity.exists({ _id: payload.id }).exec()
            );
          }

          if (event === "notification") {
            notificationEvents.push({ room, event, payload });
            notificationPersistenceChecks.push(
              Notification.exists({ _id: payload.id }).exec()
            );
          }

          if (event === "workspace:message") {
            messageEvents.push({ room, event, payload });
            messagePersistenceChecks.push(
              Message.exists({ _id: payload.id }).exec()
            );
          }
        },
      };
    },
    fetchSockets: async () => [],
  });

  await connectDatabase();
  await User.init();
  await Task.init();
  await Document.init();
  await DocumentChunk.init();
  await Activity.init();
  await Notification.init();
  await Message.init();
  await TeamMember.init();
});

test("socket connections require a configured browser origin", () => {
  assert.equal(isAllowedSocketOrigin("http://localhost:5173"), true);
  assert.equal(isAllowedSocketOrigin("https://untrusted.example"), false);
  assert.equal(isAllowedSocketOrigin(undefined), false);
});

test("socket authentication verifies origin, cookie JWT, and current user", async () => {
  const registration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "socket-auth@example.com",
      password: "correct-horse-battery",
      displayName: "Socket Auth User",
    })
    .expect(201);
  const userId = registration.body.data.user.id;
  const cookie = getCookie(registration);
  const socket = {
    handshake: {
      headers: {
        origin: "http://localhost:5173",
        cookie,
      },
    },
    data: {},
  };
  let authError;

  await authenticateSocket(socket, (error) => {
    authError = error;
  });

  assert.equal(authError, undefined);
  assert.equal(socket.data.user.id, userId);
  assert.ok(socket.data.memberships.some(({ workspaceId }) => workspaceId === userId));

  const unauthenticatedSocket = {
    handshake: {
      headers: { origin: "http://localhost:5173" },
    },
    data: {},
  };
  let unauthenticatedError;

  await authenticateSocket(unauthenticatedSocket, (error) => {
    unauthenticatedError = error;
  });

  assert.match(unauthenticatedError.message, /Authentication required/);

  const disallowedOriginSocket = {
    handshake: {
      headers: {
        origin: "https://untrusted.example",
        cookie,
      },
    },
    data: {},
  };
  let originError;

  await authenticateSocket(disallowedOriginSocket, (error) => {
    originError = error;
  });

  assert.match(originError.message, /Origin is not allowed/);
});

test("workspaces endpoint returns only server-authorized memberships", async () => {
  const workspaceRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "workspaces-owner@example.com",
      password: "correct-horse-battery",
      displayName: "Shared Workspace",
    })
    .expect(201);
  const workspaceId = workspaceRegistration.body.data.user.id;

  const memberRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "workspaces-member@example.com",
      password: "correct-horse-battery",
      displayName: "Workspace Member",
    })
    .expect(201);
  const memberId = memberRegistration.body.data.user.id;
  const memberCookie = getCookie(memberRegistration);

  await TeamMember.create({
    owner: workspaceId,
    name: "Workspace Member",
    email: "workspaces-member@example.com",
    role: "Member",
  });

  const response = await request(app)
    .get("/api/workspaces")
    .set("Cookie", memberCookie)
    .expect(200);

  const outsiderRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "workspaces-outsider@example.com",
      password: "correct-horse-battery",
      displayName: "Workspace Outsider",
    })
    .expect(201);
  const outsiderCookie = getCookie(outsiderRegistration);
  const outsiderId = outsiderRegistration.body.data.user.id;

  assert.deepEqual(
    response.body.data.map(({ id }) => id),
    [memberId, workspaceId]
  );
  assert.equal(response.body.data[0].isPersonal, true);
  assert.equal(response.body.data[1].name, "Shared Workspace");

  await request(app).get("/api/workspaces").expect(401);

  const outsiderWorkspaces = await request(app)
    .get("/api/workspaces")
    .set("Cookie", outsiderCookie)
    .expect(200);

  assert.deepEqual(
    outsiderWorkspaces.body.data.map(({ id }) => id),
    [outsiderId]
  );
});

afterAll(async () => {
  cloudinary.uploader.upload_stream = cloudinaryOriginalUpload;

  if (disconnectDatabase) {
    await disconnectDatabase();
  }

  if (mongoServer) {
    await mongoServer.stop();
  }
});

function getCookie(response) {
  const cookies = response.headers["set-cookie"];

  assert.ok(cookies, "Expected authentication cookie");

  const tokenCookie = cookies.find((cookie) =>
    cookie.startsWith("token=")
  );

  assert.ok(tokenCookie, "Expected token cookie");

  return tokenCookie.split(";")[0];
}

function hasHttpOnlyCookie(response) {
  const cookies = response.headers["set-cookie"] || [];

  return cookies.some(
    (cookie) =>
      cookie.startsWith("token=") && /httponly/i.test(cookie)
  );
}

function getTaskData(response) {
  const body = response.body;

  return (
    body?.data?.task ??
    body?.data ??
    body?.task ??
    body
  );
}

function getTaskId(response) {
  const task = getTaskData(response);

  return task?._id?.toString() ?? task?.id?.toString();
}

function getTaskList(response) {
  const body = response.body;

  const tasks =
    body?.data?.tasks ??
    body?.data ??
    body?.tasks ??
    [];

  return Array.isArray(tasks) ? tasks : [];
}

test("health endpoint and CORS policy", async () => {
  await request(app)
    .get("/api/health")
    .set("Origin", "http://localhost:5173")
    .expect(200)
    .expect(
      "access-control-allow-origin",
      "http://localhost:5173"
    );
});

test("registration validates input, sanitizes profile text and prevents duplicates", async () => {
  await request(app)
    .post("/api/auth/register")
    .send({
      email: "not-an-email",
      password: "short",
      displayName: "A",
    })
    .expect(400);

  const response = await request(app)
    .post("/api/auth/register")
    .send({
      email: "OWNER@example.com",
      password: "correct-horse-battery",
      displayName: "<b>Sample Owner</b>",
    })
    .expect(201);

  ownerCookie = getCookie(response);
  ownerId = response.body.data.user.id;

  assert.ok(ownerId);
  assert.equal(response.body.data.user.email, "owner@example.com");
  assert.equal(response.body.data.user.displayName, "Sample Owner");
  assert.equal(response.body.data.user.role, "Member");
  assert.equal("passwordHash" in response.body.data.user, false);
  assert.equal("token" in response.body.data, false);
  assert.equal(hasHttpOnlyCookie(response), true);

  await request(app)
    .post("/api/auth/register")
    .send({
      email: "owner@example.com",
      password: "correct-horse-battery",
      displayName: "Duplicate Owner",
    })
    .expect(409);

  await request(app)
    .post("/api/auth/register")
    .send({
      email: "admin@example.com",
      password: "correct-horse-battery",
      displayName: "Attempt Admin",
      role: "Admin",
    })
    .expect(400);
});

test("login rejects invalid credentials and sets an HttpOnly cookie", async () => {
  await request(app)
    .post("/api/auth/login")
    .send({
      email: "owner@example.com",
      password: "incorrect-password",
    })
    .expect(401);

  const response = await request(app)
    .post("/api/auth/login")
    .send({
      email: "OWNER@example.com",
      password: "correct-horse-battery",
    })
    .expect(200);

  assert.equal(response.body.data.user.id, ownerId);
  assert.equal(response.body.data.user.role, "Member");
  assert.equal("token" in response.body.data, false);
  assert.equal(hasHttpOnlyCookie(response), true);

  const loginCookie = getCookie(response);

  await request(app)
    .get("/api/tasks")
    .set("Cookie", loginCookie)
    .expect(200);
});

test("logout clears the authentication cookie", async () => {
  const response = await request(app)
    .post("/api/auth/logout")
    .expect(200);

  assert.equal(
    response.body.data.message,
    "Logged out successfully"
  );

  const cookies = response.headers["set-cookie"] || [];

  assert.ok(
    cookies.some((cookie) => /token=;/i.test(cookie))
  );
});

test("task CRUD is authenticated, validated, sanitized and owner-scoped", async () => {
  await request(app)
    .get("/api/tasks")
    .expect(401);

  const invalid = await request(app)
    .post("/api/tasks")
    .set("Cookie", ownerCookie)
    .send({
      title: "",
      description: "Invalid task",
    })
    .expect(400);

  assert.ok(invalid.body.error);

  const created = await request(app)
    .post("/api/tasks")
    .set("Cookie", ownerCookie)
    .send({
      title: "<b>Complete assignment</b>",
      description: "<script>alert(1)</script>Finish the work",
      status: "Pending",
    })
    .expect(201);

  const createdTask = getTaskData(created);
  taskId = getTaskId(created);

  assert.ok(taskId);
  assert.equal(createdTask.title, "Complete assignment");
  assert.equal(
    createdTask.description.includes("<script>"),
    false
  );

  const listed = await request(app)
    .get("/api/tasks")
    .set("Cookie", ownerCookie)
    .expect(200);

  assert.ok(
    getTaskList(listed).some(
      (task) => String(task._id ?? task.id) === taskId
    )
  );

  const fetched = await request(app)
    .get(`/api/tasks/${taskId}`)
    .set("Cookie", ownerCookie)
    .expect(200);

  assert.equal(getTaskId(fetched), taskId);

  const updated = await request(app)
    .patch(`/api/tasks/${taskId}`)
    .set("Cookie", ownerCookie)
    .send({
      title: "Assignment completed",
      status: "Completed",
    })
    .expect(200);

  assert.equal(getTaskData(updated).title, "Assignment completed");
  assert.equal(getTaskData(updated).status, "Completed");

  const secondAccount = await request(app)
    .post("/api/auth/register")
    .send({
      email: "other@example.com",
      password: "correct-horse-battery",
      displayName: "Other User",
    })
    .expect(201);

  const otherCookie = getCookie(secondAccount);

  await request(app)
    .get(`/api/tasks/${taskId}`)
    .set("Cookie", otherCookie)
    .expect(404);

  await request(app)
    .patch(`/api/tasks/${taskId}`)
    .set("Cookie", otherCookie)
    .send({ title: "Unauthorized update" })
    .expect(404);

  await request(app)
    .delete(`/api/tasks/${taskId}`)
    .set("Cookie", otherCookie)
    .expect(404);

  await request(app)
    .delete(`/api/tasks/${taskId}`)
    .set("Cookie", ownerCookie)
    .expect(200);

  await request(app)
    .get(`/api/tasks/${taskId}`)
    .set("Cookie", ownerCookie)
    .expect(404);
});

test("task image uploads enforce type and size and save Cloudinary secure URLs", async () => {
  cloudinary.uploader.upload_stream = (options, callback) => {
    assert.equal(options.resource_type, "image");

    const stream = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });

    stream.on("finish", () => {
      callback(null, {
        secure_url:
          "https://res.cloudinary.com/test-cloud/image/upload/test-image.png",
        public_id: "test-image",
      });
    });

    return stream;
  };

  const validPng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pS8AAAAASUVORK5CYII=",
    "base64"
  );

  const uploaded = await request(app)
    .post("/api/tasks")
    .set("Cookie", ownerCookie)
    .field("title", "Task with attachment")
    .field("description", "Upload test")
    .attach("attachment", validPng, {
      filename: "test.png",
      contentType: "image/png",
    })
    .expect(201);

  assert.equal(
    getTaskData(uploaded).attachmentUrl,
    "https://res.cloudinary.com/test-cloud/image/upload/test-image.png"
  );

  const invalidType = await request(app)
    .post("/api/tasks")
    .set("Cookie", ownerCookie)
    .field("title", "Invalid attachment")
    .attach("attachment", Buffer.from("plain text"), {
      filename: "test.txt",
      contentType: "text/plain",
    });

  assert.equal(invalidType.status, 400);

  const oversized = await request(app)
    .post("/api/tasks")
    .set("Cookie", ownerCookie)
    .field("title", "Large attachment")
    .attach(
      "attachment",
      Buffer.alloc(5 * 1024 * 1024 + 1),
      {
        filename: "large.png",
        contentType: "image/png",
      }
    );

  assert.equal(oversized.status, 413);
});

test("malformed JSON, invalid IDs and missing routes return structured errors", async () => {
  const malformed = await request(app)
    .post("/api/tasks")
    .set("Cookie", ownerCookie)
    .set("Content-Type", "application/json")
    .send('{"title":')
    .expect(400);

  assert.ok(malformed.body.error);

  const invalidId = await request(app)
    .get("/api/tasks/not-a-valid-id")
    .set("Cookie", ownerCookie)
    .expect(400);

  assert.ok(invalidId.body.error);

  await request(app)
    .get("/api/unknown-route")
    .expect(404);
});

test("AI summarizer authenticates users, enforces ownership, validates requests and rate limits provider calls", async () => {
  const aiOwnerRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "ai-owner@example.com",
      password: "correct-horse-battery",
      displayName: "AI Owner",
    })
    .expect(201);

  const aiOwnerCookie = getCookie(aiOwnerRegistration);

  const outsiderRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "ai-outsider@example.com",
      password: "correct-horse-battery",
      displayName: "AI Outsider",
    })
    .expect(201);

  const outsiderCookie = getCookie(outsiderRegistration);

  const ownerTaskResponse = await request(app)
    .post("/api/tasks")
    .set("Cookie", aiOwnerCookie)
    .send({
      title: "Prepare AI presentation",
      description: "Create slides and review the project results",
      priority: "High",
      status: "In Progress",
      dueDate: "2026-12-10",
    })
    .expect(201);

  const aiOwnerTaskId = getTaskId(ownerTaskResponse);
  assert.ok(aiOwnerTaskId);

  const outsiderTaskResponse = await request(app)
    .post("/api/tasks")
    .set("Cookie", outsiderCookie)
    .send({
      title: "Outsider private task",
      description: "This task belongs to another user",
    })
    .expect(201);

  const outsiderTaskId = getTaskId(outsiderTaskResponse);
  assert.ok(outsiderTaskId);

  let providerCalls = 0;
  let lastProviderRequest;

  jest.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    providerCalls += 1;
    lastProviderRequest = { url, options };

    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: "This task is ready for testing.",
            },
          },
        ],
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
  });

  // Authentication is required.
  await request(app)
    .post("/api/ai/summarize")
    .send({ taskId: aiOwnerTaskId })
    .expect(401);

  // Invalid task ID is rejected.
  await request(app)
    .post("/api/ai/summarize")
    .set("Cookie", aiOwnerCookie)
    .send({ taskId: "invalid-id" })
    .expect(400);

  // A Member cannot summarize another Member's task.
  await request(app)
    .post("/api/ai/summarize")
    .set("Cookie", aiOwnerCookie)
    .send({ taskId: outsiderTaskId })
    .expect(404);

  // The owner can summarize their own task.
  for (let i = 0; i < 3; i += 1) {
    const summaryResponse = await request(app)
      .post("/api/ai/summarize")
      .set("Cookie", aiOwnerCookie)
      .send({ taskId: aiOwnerTaskId })
      .expect(200);

    assert.equal(
      summaryResponse.body.data.summary,
      "This task is ready for testing."
    );

    assert.equal(
      JSON.stringify(summaryResponse.body).includes(
        "test-openrouter-key"
      ),
      false
    );
  }

  // Five requests per minute are allowed.
  // The sixth request must be rate-limited.
  const limitedResponse = await request(app)
    .post("/api/ai/summarize")
    .set("Cookie", aiOwnerCookie)
    .send({ taskId: aiOwnerTaskId })
    .expect(429);

  assert.equal(
    limitedResponse.body.error.code,
    "AI_RATE_LIMIT_EXCEEDED"
  );

  // Only the three successful requests should reach OpenRouter.
  assert.equal(providerCalls, 3);

  assert.equal(
    lastProviderRequest.url,
    "https://openrouter.ai/api/v1/chat/completions"
  );

  assert.equal(
    lastProviderRequest.options.headers.Authorization,
    "Bearer test-openrouter-key"
  );

  const providerBody = JSON.parse(
    lastProviderRequest.options.body
  );

  assert.equal(providerBody.model, "openrouter/free");

  assert.ok(
    providerBody.messages.some((message) =>
      message.content.includes("Prepare AI presentation")
    )
  );

  assert.ok(
    providerBody.messages.some((message) =>
      message.content.includes("Create slides")
    )
  );
});

test("Admin can access and manage tasks belonging to other users", async () => {
  activityEvents.length = 0;

  const memberLogin = await request(app)
    .post("/api/auth/login")
    .send({
      email: "other@example.com",
      password: "correct-horse-battery",
    })
    .expect(200);

  const memberCookie = getCookie(memberLogin);

  const memberTaskResponse = await request(app)
    .post("/api/tasks")
    .set("Cookie", memberCookie)
    .send({
      title: "Other Member Task",
      description: "Task created by another member",
      status: "Pending",
    })
    .expect(201);

  const memberTaskId = getTaskId(memberTaskResponse);

  assert.ok(memberTaskId);
  const memberTaskOwner = await Task.findById(memberTaskId)
    .select("owner")
    .lean()
    .exec();
  assert.ok(memberTaskOwner);

  // Member cannot access another Member's task.
  await request(app)
    .get(`/api/tasks/${memberTaskId}`)
    .set("Cookie", ownerCookie)
    .expect(404);

  // Promote owner to Admin in the test database.
  const promotedUser = await User.findOneAndUpdate(
    { email: "owner@example.com" },
    { $set: { role: "Admin" } },
    {
      new: true,
      runValidators: true,
    }
  )
    .select("_id email role")
    .lean()
    .exec();

  assert.ok(promotedUser);
  assert.equal(promotedUser.role, "Admin");

  // Admin can view all tasks.
  const adminTasks = await request(app)
    .get("/api/tasks")
    .set("Cookie", ownerCookie)
    .expect(200);

  assert.ok(
    getTaskList(adminTasks).some(
      (task) => String(task._id ?? task.id) === memberTaskId
    ),
    "Admin should be able to view another member's task"
  );

  // Admin can view another Member's task.
  await request(app)
    .get(`/api/tasks/${memberTaskId}`)
    .set("Cookie", ownerCookie)
    .expect(200);

  // Admin can update another Member's task.
  activityEvents.length = 0;

  const updatedTask = await request(app)
    .patch(`/api/tasks/${memberTaskId}`)
    .set("Cookie", ownerCookie)
    .send({
      title: "Admin Updated Task",
    })
    .expect(200);

  assert.equal(
    getTaskData(updatedTask).title,
    "Admin Updated Task"
  );
  assert.equal(activityEvents.length, 1);
  assert.equal(activityEvents[0].room, `workspace:${memberTaskOwner.owner}`);
  assert.equal(activityEvents[0].payload.actor, ownerId);
  assert.equal(activityEvents[0].payload.activityType, "task.updated");

  // Admin can delete another Member's task.
  await request(app)
    .delete(`/api/tasks/${memberTaskId}`)
    .set("Cookie", ownerCookie)
    .expect(200);

  assert.equal(activityEvents.length, 2);
  assert.equal(activityEvents[1].room, `workspace:${memberTaskOwner.owner}`);
  assert.equal(activityEvents[1].payload.actor, ownerId);
  assert.equal(activityEvents[1].payload.activityType, "task.deleted");

  await request(app)
    .get(`/api/tasks/${memberTaskId}`)
    .set("Cookie", ownerCookie)
    .expect(404);
});

test("Admin can summarize a task owned by another Member", async () => {
  const memberRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "ai-admin-member@example.com",
      password: "correct-horse-battery",
      displayName: "AI Admin Test Member",
    })
    .expect(201);

  const memberCookie = getCookie(memberRegistration);

  const memberTaskResponse = await request(app)
    .post("/api/tasks")
    .set("Cookie", memberCookie)
    .send({
      title: "Admin summary test task",
      description: "A task created by a Member",
      priority: "Medium",
      status: "Pending",
    })
    .expect(201);

  const memberTaskId = getTaskId(memberTaskResponse);
  assert.ok(memberTaskId);

  jest.spyOn(globalThis, "fetch").mockImplementation(async () => {
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: "Admin successfully summarized this member task.",
            },
          },
        ],
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
  });

  const response = await request(app)
    .post("/api/ai/summarize")
    .set("Cookie", ownerCookie)
    .send({ taskId: memberTaskId })
    .expect(200);

  assert.equal(
    response.body.data.summary,
    "Admin successfully summarized this member task."
  );
});

test("activity feed is authenticated and limited to authorized workspaces", async () => {
  const workspaceRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "activity-workspace@example.com",
      password: "correct-horse-battery",
      displayName: "Activity Workspace",
    })
    .expect(201);

  const workspaceId = workspaceRegistration.body.data.user.id;
  const workspaceCookie = getCookie(workspaceRegistration);

  const memberRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "activity-member@example.com",
      password: "correct-horse-battery",
      displayName: "Activity Member",
    })
    .expect(201);

  const memberCookie = getCookie(memberRegistration);

  await TeamMember.create({
    owner: workspaceId,
    name: "Activity Member",
    email: "activity-member@example.com",
    role: "Member",
  });

  const outsiderRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "activity-outsider@example.com",
      password: "correct-horse-battery",
      displayName: "Activity Outsider",
    })
    .expect(201);

  const outsiderCookie = getCookie(outsiderRegistration);
  const outsiderId = outsiderRegistration.body.data.user.id;

  await request(app)
    .post("/api/tasks")
    .set("Cookie", workspaceCookie)
    .send({
      title: "Attempted workspace override",
      workspaceId: outsiderId,
    })
    .expect(400);

  const created = await request(app)
    .post("/api/tasks")
    .set("Cookie", workspaceCookie)
    .send({
      title: "Workspace activity task",
      description: "Creates a workspace activity",
    })
    .expect(201);

  const createdTaskId = getTaskId(created);

  await request(app)
    .get("/api/activities")
    .expect(401);

  const ownerActivities = await request(app)
    .get("/api/activities?limit=10")
    .set("Cookie", workspaceCookie)
    .expect(200);

  const memberActivities = await request(app)
    .get("/api/activities")
    .set("Cookie", memberCookie)
    .expect(200);

  const outsiderActivities = await request(app)
    .get("/api/activities")
    .set("Cookie", outsiderCookie)
    .expect(200);

  for (const response of [ownerActivities, memberActivities]) {
    const activity = response.body.data.find(
      (item) => item.relatedTaskId === createdTaskId
    );

    assert.ok(activity);
    assert.equal(activity.actor, workspaceId);
    assert.equal(activity.actorName, "Activity Workspace");
    assert.equal(activity.workspaceId, workspaceId);
    assert.equal(activity.activityType, "task.created");
    assert.match(activity.description, /Workspace activity task/);
    assert.ok(activity.createdAt);
    assert.ok(activity.updatedAt);
  }

  assert.equal(outsiderActivities.body.data.length, 0);

  await request(app)
    .get(`/api/activities?workspaceId=${workspaceId}`)
    .set("Cookie", outsiderCookie)
    .expect(400);

  await request(app)
    .get("/api/activities?limit=invalid")
    .set("Cookie", workspaceCookie)
    .expect(400);
});

test("successful task create, update and delete persist and emit workspace activities", async () => {
  activityEvents.length = 0;
  activityPersistenceChecks.length = 0;

  const registration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "task-activity-owner@example.com",
      password: "correct-horse-battery",
      displayName: "Task Activity Owner",
    })
    .expect(201);

  const actorId = registration.body.data.user.id;
  const cookie = getCookie(registration);

  const created = await request(app)
    .post("/api/tasks")
    .set("Cookie", cookie)
    .send({ title: "Activity lifecycle task" })
    .expect(201);

  const createdTaskId = getTaskId(created);

  await request(app)
    .patch(`/api/tasks/${createdTaskId}`)
    .set("Cookie", cookie)
    .send({ status: "In Progress" })
    .expect(200);

  await request(app)
    .delete(`/api/tasks/${createdTaskId}`)
    .set("Cookie", cookie)
    .expect(200);

  assert.deepEqual(
    activityEvents.map((item) => item.payload.activityType),
    ["task.created", "task.updated", "task.deleted"]
  );
  assert.ok(
    activityEvents.every(
      ({ room, event, payload }) =>
        room === `workspace:${actorId}` &&
        event === "activity" &&
        payload.actor === actorId &&
        payload.workspaceId === actorId &&
        payload.relatedTaskId === createdTaskId
    )
  );
  assert.ok(
    activityEvents.every(
      ({ payload }) => payload.actorName === "Task Activity Owner"
    )
  );

  const persistenceResults = await Promise.all(activityPersistenceChecks);
  assert.ok(persistenceResults.every(Boolean));

  const savedActivities = await Activity.find({
    _id: { $in: activityEvents.map((item) => item.payload.id) },
  }).exec();

  assert.equal(savedActivities.length, 3);
  assert.ok(
    savedActivities.every(
      (activity) =>
        activity.actor.toString() === actorId &&
        activity.workspaceId.toString() === actorId &&
        activity.relatedTaskId.toString() === createdTaskId
    )
  );
});

test("notifications are workspace-scoped, persisted before emission, and support read status", async () => {
  notificationEvents.length = 0;
  notificationPersistenceChecks.length = 0;

  const workspaceRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "notification-workspace@example.com",
      password: "correct-horse-battery",
      displayName: "Notification Workspace",
    })
    .expect(201);

  const workspaceId = workspaceRegistration.body.data.user.id;
  const workspaceCookie = getCookie(workspaceRegistration);

  const recipientRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "notification-recipient@example.com",
      password: "correct-horse-battery",
      displayName: "Notification Recipient",
    })
    .expect(201);

  const recipientId = recipientRegistration.body.data.user.id;
  const recipientCookie = getCookie(recipientRegistration);

  await TeamMember.create({
    owner: workspaceId,
    name: "Notification Recipient",
    email: "notification-recipient@example.com",
    role: "Member",
  });

  const outsiderRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "notification-outsider@example.com",
      password: "correct-horse-battery",
      displayName: "Notification Outsider",
    })
    .expect(201);

  const outsiderId = outsiderRegistration.body.data.user.id;
  const outsiderCookie = getCookie(outsiderRegistration);

  const created = await request(app)
    .post("/api/tasks")
    .set("Cookie", workspaceCookie)
    .send({ title: "Notify workspace members" })
    .expect(201);

  const taskId = getTaskId(created);

  assert.equal(notificationEvents.length, 2);
  assert.deepEqual(
    new Set(notificationEvents.map((item) => item.room)),
    new Set([`user:${workspaceId}`, `user:${recipientId}`])
  );
  assert.ok(
    notificationEvents.every(
      ({ event, payload }) =>
        event === "notification" &&
        payload.workspaceId === workspaceId &&
        payload.actor === workspaceId &&
        payload.type === "task.created" &&
        payload.message.includes("Notify workspace members") &&
        payload.isRead === false
    )
  );
  assert.ok(
    (await Promise.all(notificationPersistenceChecks)).every(Boolean)
  );

  await request(app)
    .get("/api/notifications")
    .expect(401);

  const ownerNotifications = await request(app)
    .get("/api/notifications")
    .set("Cookie", workspaceCookie)
    .expect(200);
  const recipientNotifications = await request(app)
    .get("/api/notifications")
    .set("Cookie", recipientCookie)
    .expect(200);
  const outsiderNotifications = await request(app)
    .get("/api/notifications")
    .set("Cookie", outsiderCookie)
    .expect(200);

  const ownerNotification = ownerNotifications.body.data.notifications[0];
  const recipientNotification =
    recipientNotifications.body.data.notifications[0];

  assert.equal(ownerNotification.recipient, workspaceId);
  assert.equal(ownerNotification.workspaceId, workspaceId);
  assert.equal(ownerNotification.relatedActivityId, notificationEvents[0].payload.relatedActivityId);
  assert.equal(ownerNotifications.body.data.unreadCount, 1);
  assert.equal(recipientNotification.recipient, recipientId);
  assert.equal(recipientNotifications.body.data.unreadCount, 1);
  assert.equal(outsiderNotifications.body.data.notifications.length, 0);
  assert.equal(outsiderNotifications.body.data.unreadCount, 0);

  await request(app)
    .patch(`/api/notifications/${ownerNotification.id}/read`)
    .set("Cookie", outsiderCookie)
    .send({ recipient: outsiderId })
    .expect(404);

  const readNotification = await request(app)
    .patch(`/api/notifications/${ownerNotification.id}/read`)
    .set("Cookie", workspaceCookie)
    .send({ recipient: outsiderId })
    .expect(200);

  assert.equal(readNotification.body.data.isRead, true);
  assert.equal(readNotification.body.data.recipient, workspaceId);

  const ownerAfterRead = await request(app)
    .get("/api/notifications")
    .set("Cookie", workspaceCookie)
    .expect(200);

  assert.equal(ownerAfterRead.body.data.unreadCount, 0);

  const readAll = await request(app)
    .patch("/api/notifications/read-all")
    .set("Cookie", recipientCookie)
    .expect(200);

  assert.equal(readAll.body.data.unreadCount, 0);
  assert.equal(readAll.body.data.modifiedCount, 1);

  const recipientAfterReadAll = await request(app)
    .get("/api/notifications")
    .set("Cookie", recipientCookie)
    .expect(200);

  assert.equal(recipientAfterReadAll.body.data.notifications[0].isRead, true);
  assert.equal(recipientAfterReadAll.body.data.unreadCount, 0);
  assert.ok(taskId);
});

test("workspace chat enforces membership, validates sender input, and paginates saved messages", async () => {
  messageEvents.length = 0;
  messagePersistenceChecks.length = 0;

  const workspaceRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "chat-workspace@example.com",
      password: "correct-horse-battery",
      displayName: "Chat Workspace",
    })
    .expect(201);

  const workspaceId = workspaceRegistration.body.data.user.id;
  const workspaceCookie = getCookie(workspaceRegistration);
  const workspaceSocketData = {
    user: {
      id: workspaceId,
      displayName: "Chat Workspace",
    },
    memberships: [{ workspaceId, role: "Member" }],
  };

  const memberRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "chat-member@example.com",
      password: "correct-horse-battery",
      displayName: "Chat Member",
    })
    .expect(201);

  const memberId = memberRegistration.body.data.user.id;
  const memberCookie = getCookie(memberRegistration);

  await TeamMember.create({
    owner: workspaceId,
    name: "Chat Member",
    email: "chat-member@example.com",
    role: "Member",
  });

  const memberSocketData = {
    user: {
      id: memberId,
      displayName: "Chat Member",
    },
    memberships: [{ workspaceId, role: "Member" }],
  };

  const outsiderRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "chat-outsider@example.com",
      password: "correct-horse-battery",
      displayName: "Chat Outsider",
    })
    .expect(201);

  const outsiderId = outsiderRegistration.body.data.user.id;
  const outsiderCookie = getCookie(outsiderRegistration);
  const io = app.get("io");

  await assert.rejects(
    createWorkspaceMessage(io, workspaceSocketData, {
      workspaceId,
      text: "   ",
    }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    createWorkspaceMessage(io, workspaceSocketData, {
      workspaceId,
      text: "x".repeat(1001),
    }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    createWorkspaceMessage(io, workspaceSocketData, {
      workspaceId,
      text: "Message with spoofed sender",
      senderId: outsiderId,
    }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    createWorkspaceMessage(
      io,
      {
        user: { id: outsiderId, displayName: "Chat Outsider" },
        memberships: [{ workspaceId: outsiderId, role: "Member" }],
      },
      { workspaceId, text: "Unauthorized message" }
    ),
    (error) => error.statusCode === 403
  );

  assert.equal(await Message.countDocuments().exec(), 0);
  assert.equal(messageEvents.length, 0);

  const firstMessage = await createWorkspaceMessage(
    io,
    workspaceSocketData,
    { workspaceId, text: "First workspace message" }
  );
  const secondMessage = await createWorkspaceMessage(
    io,
    workspaceSocketData,
    { workspaceId, text: "Second workspace message" }
  );
  const thirdMessage = await createWorkspaceMessage(
    io,
    memberSocketData,
    { workspaceId, text: "Third workspace message" }
  );

  assert.equal(firstMessage.senderId, workspaceId);
  assert.equal(firstMessage.senderName, "Chat Workspace");
  assert.equal(thirdMessage.senderId, memberId);
  assert.equal(thirdMessage.senderName, "Chat Member");
  assert.ok(
    (await Promise.all(messagePersistenceChecks)).every(Boolean)
  );
  assert.ok(
    messageEvents.every(
      ({ room, event, payload }) =>
        room === `workspace:${workspaceId}` &&
        event === "workspace:message" &&
        payload.workspaceId === workspaceId
    )
  );

  await request(app)
    .get(`/api/messages?workspaceId=${workspaceId}`)
    .expect(401);

  const latestPage = await request(app)
    .get(`/api/messages?workspaceId=${workspaceId}&limit=2`)
    .set("Cookie", workspaceCookie)
    .expect(200);

  assert.deepEqual(
    latestPage.body.data.messages.map((message) => message.id),
    [secondMessage.id, thirdMessage.id]
  );
  assert.equal(latestPage.body.data.hasMore, true);
  assert.equal(latestPage.body.data.messages[1].senderName, "Chat Member");

  const earlierPage = await request(app)
    .get(
      `/api/messages?workspaceId=${workspaceId}&limit=2&before=${latestPage.body.data.nextCursor}`
    )
    .set("Cookie", workspaceCookie)
    .expect(200);

  assert.deepEqual(
    earlierPage.body.data.messages.map((message) => message.id),
    [firstMessage.id]
  );
  assert.equal(earlierPage.body.data.hasMore, false);

  const memberHistory = await request(app)
    .get(`/api/messages?workspaceId=${workspaceId}`)
    .set("Cookie", memberCookie)
    .expect(200);

  assert.equal(memberHistory.body.data.messages.length, 3);

  await request(app)
    .get(`/api/messages?workspaceId=${workspaceId}`)
    .set("Cookie", outsiderCookie)
    .expect(403);

  await request(app)
    .get(`/api/messages?workspaceId=${workspaceId}&senderId=${outsiderId}`)
    .set("Cookie", workspaceCookie)
    .expect(400);

  assert.equal(await Message.countDocuments().exec(), 3);

  await TeamMember.deleteOne({
    owner: workspaceId,
    email: "chat-member@example.com",
  }).exec();

  await assert.rejects(
    createWorkspaceMessage(io, memberSocketData, {
      workspaceId,
      text: "Message after membership was revoked",
    }),
    (error) => error.statusCode === 403
  );
  assert.equal(await Message.countDocuments().exec(), 3);
});

test("team membership changes refresh connected socket workspace rooms", async () => {
  const workspaceRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "socket-refresh-owner@example.com",
      password: "correct-horse-battery",
      displayName: "Socket Refresh Owner",
    })
    .expect(201);
  const workspaceId = workspaceRegistration.body.data.user.id;

  const memberRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "socket-refresh-member@example.com",
      password: "correct-horse-battery",
      displayName: "Socket Refresh Member",
    })
    .expect(201);
  const memberId = memberRegistration.body.data.user.id;

  const socket = {
    data: { user: { id: memberId } },
    rooms: new Set([`socket:${memberId}`, `user:${memberId}`]),
    async join(room) {
      this.rooms.add(room);
    },
    async leave(room) {
      this.rooms.delete(room);
    },
    async disconnect() {},
  };
  const io = { fetchSockets: async () => [socket] };

  await TeamMember.create({
    owner: workspaceId,
    name: "Socket Refresh Member",
    email: "socket-refresh-member@example.com",
    role: "Member",
  });
  await refreshSocketWorkspaceMemberships(io);
  assert.ok(socket.rooms.has(`workspace:${workspaceId}`));

  await TeamMember.deleteOne({
    owner: workspaceId,
    email: "socket-refresh-member@example.com",
  }).exec();
  await refreshSocketWorkspaceMemberships(io);
  assert.ok(!socket.rooms.has(`workspace:${workspaceId}`));
});

test("PDF document RAG validates, stores, retrieves, and cites authorized content", async () => {
  const {
    extractPdfText,
    chunkDocumentPages,
    retrieveDocumentChunks,
    buildSourceCitations,
  } = await import("../src/services/documentService.js");
  const { generateEmbeddings } = await import("../src/services/aiService.js");

  const pdfBuffer = createTestPdf("PulseWorks RAG test document");
  const extracted = await extractPdfText(pdfBuffer);

  assert.equal(extracted.pageCount, 1);
  assert.match(extracted.pages[0].text, /PulseWorks RAG test document/);

  const chunks = chunkDocumentPages(
    [{ pageNumber: 1, text: "abcdefghijklmno" }],
    8,
    3
  );
  assert.ok(chunks.length > 1);
  assert.equal(chunks[1].text.slice(0, 3), chunks[0].text.slice(-3));

  const crossPageChunks = chunkDocumentPages(
    [
      { pageNumber: 1, text: "abcdefghij" },
      { pageNumber: 2, text: "klmnopqrst" },
    ],
    8,
    3
  );
  assert.ok(
    crossPageChunks.some(
      (chunk) => chunk.pageNumbers.length > 1
    )
  );

  const embeddingResponse = () =>
    new Response(
      JSON.stringify({
        data: [{ embedding: Array(64).fill(0.1) }],
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );

  const fetchSpy = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => embeddingResponse());

  const generated = await generateEmbeddings(["test"]);
  assert.equal(generated.length, 1);
  assert.equal(generated[0].length, 64);
  assert.ok(generated[0].every((value) => value === 0.1));

  const ragTaskResponse = await request(app)
    .post("/api/tasks")
    .set("Cookie", ownerCookie)
    .send({
      title: "RAG document task",
      description: "Document question testing",
    })
    .expect(201);
  const ragTaskId = getTaskId(ragTaskResponse);

  const uploaded = await request(app)
    .post(`/api/tasks/${ragTaskId}/documents`)
    .set("Cookie", ownerCookie)
    .attach("document", pdfBuffer, {
      filename: "rag-test.pdf",
      contentType: "application/pdf",
    })
    .expect(201);

  const documentId = uploaded.body.data.id;
  assert.equal(uploaded.body.data.fileName, "rag-test.pdf");
  assert.equal(uploaded.body.data.pageCount, 1);
  assert.equal(uploaded.body.data.status, "ready");

  const storedDocument = await Document.findById(documentId).exec();
  const storedChunks = await DocumentChunk.find({
    document: documentId,
  }).exec();

  assert.ok(storedDocument.fileData.length > 0);
  assert.equal(storedChunks.length, 1);
  assert.equal(storedChunks[0].embedding.length, 64);
  assert.ok(
    Array.from(storedChunks[0].embedding).every((value) => value === 0.1)
  );

  const invalidPdf = await request(app)
    .post(`/api/tasks/${ragTaskId}/documents`)
    .set("Cookie", ownerCookie)
    .attach("document", Buffer.from("not a pdf"), {
      filename: "invalid.pdf",
      contentType: "application/pdf",
    })
    .expect(400);
  assert.equal(invalidPdf.body.error.code, "INVALID_PDF");

  const oversizedPdf = await request(app)
    .post(`/api/tasks/${ragTaskId}/documents`)
    .set("Cookie", ownerCookie)
    .attach(
      "document",
      Buffer.alloc(10 * 1024 * 1024 + 1),
      {
        filename: "oversized.pdf",
        contentType: "application/pdf",
      }
    )
    .expect(413);
  assert.equal(oversizedPdf.body.error.code, "FILE_TOO_LARGE");

  const authorized = await request(app)
    .get(`/api/tasks/${ragTaskId}/documents/${documentId}`)
    .set("Cookie", ownerCookie)
    .expect(200);
  assert.equal(authorized.body.data.fileName, "rag-test.pdf");

  const outsiderRegistration = await request(app)
    .post("/api/auth/register")
    .send({
      email: "rag-outsider@example.com",
      password: "correct-horse-battery",
      displayName: "RAG Outsider",
    })
    .expect(201);
  const outsiderCookie = getCookie(outsiderRegistration);

  await request(app)
    .get(`/api/tasks/${ragTaskId}/documents/${documentId}`)
    .set("Cookie", outsiderCookie)
    .expect(404);

  const aggregateSpy = jest
    .spyOn(DocumentChunk, "aggregate")
    .mockResolvedValue([
      {
        text: "PulseWorks RAG test document",
        documentName: "rag-test.pdf",
        pageNumber: 1,
        pageNumbers: [1],
        chunkIndex: 0,
        score: 0.9,
      },
    ]);

  fetchSpy.mockImplementation(async (url) => {
    if (String(url).includes("/embeddings")) {
      return embeddingResponse();
    }

    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content:
                "The document contains a PulseWorks RAG test document [1].",
            },
          },
        ],
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  });

  const answer = await request(app)
    .post(
      `/api/tasks/${ragTaskId}/documents/${documentId}/questions`
    )
    .set("Cookie", ownerCookie)
    .send({ question: "What does the document contain?" })
    .expect(200);

  assert.equal(answer.body.data.retrieved, true);
  assert.match(answer.body.data.answer, /\[1\]/);
  assert.deepEqual(answer.body.data.sources, [
    {
      citation: "[1]",
      documentName: "rag-test.pdf",
      pageNumber: 1,
      chunkIndex: 0,
    },
  ]);

  aggregateSpy.mockResolvedValue([]);
  const emptyAnswer = await request(app)
    .post(
      `/api/tasks/${ragTaskId}/documents/${documentId}/questions`
    )
    .set("Cookie", ownerCookie)
    .send({ question: "What is not in the document?" })
    .expect(200);

  assert.equal(emptyAnswer.body.data.retrieved, false);
  assert.deepEqual(emptyAnswer.body.data.sources, []);
  assert.match(emptyAnswer.body.data.answer, /could not find relevant/i);

  await assert.rejects(
    retrieveDocumentChunks({
      question: "Missing vector configuration",
      owner: ownerId,
      task: ragTaskId,
      document: documentId,
      vectorIndexName: "",
    }),
    (error) => error.code === "VECTOR_SEARCH_NOT_CONFIGURED"
  );

  assert.deepEqual(
    buildSourceCitations([
      {
        documentName: "rag-test.pdf",
        pageNumber: 1,
        chunkIndex: 0,
      },
      {
        documentName: "rag-test.pdf",
        pageNumber: 1,
        chunkIndex: 1,
      },
    ]),
    [
      {
        citation: "[1]",
        documentName: "rag-test.pdf",
        pageNumber: 1,
        chunkIndex: 0,
      },
      {
        citation: "[2]",
        documentName: "rag-test.pdf",
        pageNumber: 1,
        chunkIndex: 1,
      },
    ]
  );

  aggregateSpy.mockRestore();
  fetchSpy.mockRestore();
});

function createTestPdf(text) {
  const escapedText = text.replace(/([\\()])/g, "\\$1");
  const stream = `BT /F1 12 Tf 72 720 Td (${escapedText}) Tj ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, "binary"));
    pdf += object;
  }

  const xrefOffset = Buffer.byteLength(pdf, "binary");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";

  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "binary");
}