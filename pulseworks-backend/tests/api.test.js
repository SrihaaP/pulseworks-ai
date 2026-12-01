import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";

let app;
let User;
let Task;
let mongoServer;
let ownerToken;
let ownerId;
let taskId;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.NODE_ENV = "test";
  process.env.MONGODB_URI = mongoServer.getUri();
  process.env.JWT_SECRET = "integration-test-secret-with-at-least-32-chars";
  process.env.JWT_EXPIRES_IN = "1h";
  process.env.CORS_ORIGINS = "http://localhost:5173";

  const [appModule, databaseModule, userModule, taskModule] = await Promise.all([
    import("../src/app.js"),
    import("../src/config/database.js"),
    import("../src/models/User.js"),
    import("../src/models/Task.js"),
  ]);
  app = appModule.default;
  User = userModule.User;
  Task = taskModule.Task;

  await databaseModule.connectDatabase();
  await Promise.all([User.init(), Task.init()]);
});

after(async () => {
  const { disconnectDatabase } = await import("../src/config/database.js");
  await disconnectDatabase();
  await mongoServer?.stop();
});

test("health endpoint and CORS policy", async () => {
  const health = await request(app).get("/api/health").expect(200);
  assert.equal(health.body.data.status, "ok");
  assert.equal(health.headers["x-content-type-options"], "nosniff");
  assert.equal(health.headers["x-powered-by"], undefined);

  await request(app)
    .get("/api/health")
    .set("Origin", "https://untrusted.example")
    .expect(403);

  await request(app)
    .get("/api/health")
    .set("Origin", "http://localhost:5173")
    .expect(200)
    .expect("access-control-allow-origin", "http://localhost:5173");
});

test("registration validates input, sanitizes profile text and prevents duplicates", async () => {
  await request(app)
    .post("/api/auth/register")
    .send({ email: "not-an-email", password: "short", displayName: "A" })
    .expect(400);

  const response = await request(app)
    .post("/api/auth/register")
    .send({
      email: "OWNER@example.com",
      password: "correct-horse-battery",
      displayName: "<b>Sample Owner</b>",
    })
    .expect(201);

  ownerToken = response.body.data.token;
  ownerId = response.body.data.user.id;
  assert.equal(response.body.data.user.email, "owner@example.com");
  assert.equal(response.body.data.user.displayName, "Sample Owner");
  assert.equal("passwordHash" in response.body.data.user, false);

  await request(app)
    .post("/api/auth/register")
    .send({
      email: "owner@example.com",
      password: "correct-horse-battery",
      displayName: "Duplicate Owner",
    })
    .expect(409);
});

test("login rejects invalid credentials and returns a usable token", async () => {
  await request(app)
    .post("/api/auth/login")
    .send({ email: "owner@example.com", password: "incorrect-password" })
    .expect(401);

  const response = await request(app)
    .post("/api/auth/login")
    .send({ email: "OWNER@example.com", password: "correct-horse-battery" })
    .expect(200);

  assert.equal(response.body.data.user.id, ownerId);
  assert.equal(typeof response.body.data.token, "string");
});

test("task CRUD is authenticated, validated, sanitized and owner-scoped", async () => {
  await request(app).get("/api/tasks").expect(401);

  const invalid = await request(app)
    .post("/api/tasks")
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ title: "x", unexpected: "field" })
    .expect(400);
  assert.equal(invalid.body.error.code, "VALIDATION_ERROR");

  const created = await request(app)
    .post("/api/tasks")
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({
      title: "<b>Prepare release plan</b>",
      description: "<script>alert(1)</script>Review checklist",
      dueDate: "2026-12-21",
      priority: "High",
    })
    .expect(201);

  taskId = created.body.data.id;
  assert.equal(created.body.data.title, "Prepare release plan");
  assert.equal(created.body.data.description, "Review checklist");
  assert.equal(created.body.data.status, "Pending");
  assert.equal("owner" in created.body.data, false);

  await request(app)
    .post("/api/tasks")
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ title: "  prepare   release plan " })
    .expect(409);

  const list = await request(app)
    .get("/api/tasks?status=Pending")
    .set("Authorization", `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].id, taskId);

  const read = await request(app)
    .get(`/api/tasks/${taskId}`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .expect(200);
  assert.equal(read.body.data.id, taskId);

  const updated = await request(app)
    .patch(`/api/tasks/${taskId}`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ status: "Completed", title: "<i>Release checklist</i>" })
    .expect(200);
  assert.equal(updated.body.data.status, "Completed");
  assert.equal(updated.body.data.title, "Release checklist");

  await request(app)
    .patch(`/api/tasks/${taskId}`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ status: "Done" })
    .expect(400);

  const secondAccount = await request(app)
    .post("/api/auth/register")
    .send({
      email: "other@example.com",
      password: "another-secure-password",
      displayName: "Other User",
    })
    .expect(201);

  const otherToken = secondAccount.body.data.token;
  const otherTasks = await request(app)
    .get("/api/tasks")
    .set("Authorization", `Bearer ${otherToken}`)
    .expect(200);
  assert.equal(otherTasks.body.data.length, 0);

  await request(app)
    .get(`/api/tasks/${taskId}`)
    .set("Authorization", `Bearer ${otherToken}`)
    .expect(404);

  await request(app)
    .delete(`/api/tasks/${taskId}`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .expect(200, { data: { id: taskId, deleted: true } });

  await request(app)
    .get(`/api/tasks/${taskId}`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .expect(404);
});

test("malformed JSON, invalid IDs and missing routes return structured errors", async () => {
  const badJson = await request(app)
    .post("/api/auth/login")
    .set("Content-Type", "application/json")
    .send('{"email":');
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.error.code, "INVALID_JSON");

  const invalidId = await request(app)
    .get("/api/tasks/not-an-id")
    .set("Authorization", `Bearer ${ownerToken}`)
    .expect(400);
  assert.equal(invalidId.body.error.code, "INVALID_IDENTIFIER");

  const missingRoute = await request(app).get("/api/missing").expect(404);
  assert.equal(missingRoute.body.error.code, "NOT_FOUND");
});
