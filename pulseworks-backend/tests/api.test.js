import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Writable } from "node:stream";
import { v2 as cloudinary } from "cloudinary";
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
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-api-key";
  process.env.CLOUDINARY_API_SECRET = "test-api-secret";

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

test("task image uploads enforce type and size and save Cloudinary secure URLs", async () => {
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lE8AAAAASUVORK5CYII=",
    "base64"
  );
  const secureUrl =
    "https://res.cloudinary.com/test-cloud/image/upload/v1/pulseworks/tasks/sample.png";
  const originalUploadStream = cloudinary.uploader.upload_stream;
  let uploadCount = 0;

  cloudinary.uploader.upload_stream = (options, callback) => {
    assert.equal(options.resource_type, "image");
    return new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
      final(done) {
        uploadCount += 1;
        assert.equal(cloudinary.config().secure, true);
        callback(null, { secure_url: secureUrl });
        done();
      },
    });
  };

  try {
    const created = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${ownerToken}`)
      .field("title", "Task with image")
      .attach("attachment", image, { filename: "sample.png", contentType: "image/png" })
      .expect(201);

    assert.equal(created.body.data.attachmentUrl, secureUrl);
    assert.match(created.body.data.attachmentUrl, /^https:\/\//);

    const storedTask = await Task.findById(created.body.data.id).exec();
    assert.equal(storedTask.attachmentUrl, secureUrl);

    const updated = await request(app)
      .patch(`/api/tasks/${created.body.data.id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("attachment", image, { filename: "sample.png", contentType: "image/png" })
      .expect(200);
    assert.equal(updated.body.data.attachmentUrl, secureUrl);

    const oversized = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${ownerToken}`)
      .field("title", "Oversized task image")
      .attach("attachment", Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: "large.png",
        contentType: "image/png",
      })
      .expect(413);
    assert.equal(oversized.body.error.code, "FILE_TOO_LARGE");

    const nonImage = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${ownerToken}`)
      .field("title", "Non image attachment")
      .attach("attachment", Buffer.from("not an image"), {
        filename: "document.pdf",
        contentType: "application/pdf",
      })
      .expect(400);
    assert.equal(nonImage.body.error.code, "INVALID_FILE_TYPE");

    const spoofedImage = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${ownerToken}`)
      .field("title", "Spoofed image attachment")
      .attach("attachment", Buffer.from("not an image"), {
        filename: "image.png",
        contentType: "image/png",
      })
      .expect(400);
    assert.equal(spoofedImage.body.error.code, "INVALID_FILE_TYPE");
    assert.equal(uploadCount, 2);
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
  }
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
