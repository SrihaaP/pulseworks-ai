import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Writable } from "node:stream";
import request from "supertest";
import { v2 as cloudinary } from "cloudinary";
import { MongoMemoryServer } from "mongodb-memory-server";

let app;
let connectDatabase;
let disconnectDatabase;
let User;
let Task;
let ownerCookie;
let ownerId;
let taskId;
let mongoServer;

const cloudinaryOriginalUpload = cloudinary.uploader.upload_stream;

before(async () => {
  mongoServer = await MongoMemoryServer.create();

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

  const appModule = await import("../src/app.js");
  const databaseModule = await import("../src/config/database.js");
  const userModule = await import("../src/models/User.js");
  const taskModule = await import("../src/models/Task.js");

  app = appModule.default;
  connectDatabase = databaseModule.connectDatabase;
  disconnectDatabase = databaseModule.disconnectDatabase;
  User = userModule.User;
  Task = taskModule.Task;

  await connectDatabase();
  await User.init();
  await Task.init();
});

after(async () => {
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

test("AI summarizer authenticates users, enforces ownership, validates requests and rate limits provider calls", async (t) => {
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

  t.mock.method(globalThis, "fetch", async (url, options) => {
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

  // Admin can delete another Member's task.
  await request(app)
    .delete(`/api/tasks/${memberTaskId}`)
    .set("Cookie", ownerCookie)
    .expect(200);

  await request(app)
    .get(`/api/tasks/${memberTaskId}`)
    .set("Cookie", ownerCookie)
    .expect(404);
});

test("Admin can summarize a task owned by another Member", async (t) => {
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

  t.mock.method(globalThis, "fetch", async () => {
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