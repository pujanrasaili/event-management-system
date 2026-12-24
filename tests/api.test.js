const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomUUID, randomBytes } = require("node:crypto");
const { once } = require("node:events");
const { setTimeout: delay } = require("node:timers/promises");
const net = require("node:net");
const mongoose = require("mongoose");

const databaseName = `event_test_${randomUUID().replace(/-/g, "")}`;
const mongoUri = `mongodb://127.0.0.1:27028/${databaseName}`;

let database;
let server;
let serverClosed;
let baseUrl;
let output = "";
let startupError;

async function getFreePort() {
  const socket = net.createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve, reject) => {
    socket.close((error) => error ? reject(error) : resolve());
  });
  return port;
}

before(async () => {
  database = mongoose.createConnection(mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });

  await database.asPromise();

  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;

  server = spawn(process.execPath, ["src/server.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      MONGO_URI: mongoUri,
      JWT_SECRET: randomBytes(32).toString("hex"),
      NODE_ENV: "production",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  serverClosed = new Promise((resolve) => {
    server.once("close", resolve);
  });

  server.on("error", (error) => {
    startupError = error;
  });

  server.stdout.on("data", (data) => {
    output += data.toString();
  });

  server.stderr.on("data", (data) => {
    output += data.toString();
  });

  for (let attempt = 0; attempt < 150; attempt++) {
    if (startupError) throw startupError;

    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(`API exited during startup:\n${output}`);
    }

    if (
      output.includes(`Server running on http://localhost:${port}`) &&
      output.includes("MongoDB Connected:")
    ) {
      return;
    }

    await delay(100);
  }

  throw new Error(`API startup timed out:\n${output}`);
});

after(async () => {
  try {
    if (server) {
      if (server.exitCode === null && server.signalCode === null) {
        server.kill();
      }
      await serverClosed;
    }
  } finally {
    if (database) {
      try {
        if (database.readyState === 1) {
          await database.dropDatabase();
        }
      } finally {
        await database.close();
      }
    }
  }
});

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    signal: AbortSignal.timeout(5000),
  });

  const body = response.headers
    .get("content-type")
    ?.includes("application/json")
    ? await response.json()
    : await response.text();

  return { status: response.status, body };
}

test("API homepage returns HTTP 200", async () => {
  const response = await request("/");
  assert.equal(response.status, 200);
  assert.match(response.body, /Event Management System API is running/);
});

test("Public events endpoint returns an empty event list", async () => {
  const response = await request("/api/events");
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.events, []);
  assert.equal(response.body.totalEvents, 0);
});

test("Protected profile rejects unauthenticated requests", async () => {
  const response = await request("/api/auth/me");
  assert.equal(response.status, 401);
});

test("Unknown route returns 404 without a production stack trace", async () => {
  const response = await request("/nonexistent-route");
  assert.equal(response.status, 404);
  assert.equal(response.body.stack, undefined);
});

test("Invalid event ID returns 404 without a production stack trace", async () => {
  const response = await request("/api/events/invalid-id");
  assert.equal(response.status, 404);
  assert.equal(response.body.stack, undefined);
});

const bcrypt = require("bcryptjs");

function jsonOptions(method, body, token) {
  const headers = { "Content-Type": "application/json" };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

async function registerFixture() {
  const credentials = {
    name: "Test User",
    email: `test-${randomUUID()}@example.com`,
    password: "TestPassword123!",
  };

  const response = await request(
    "/api/auth/register",
    jsonOptions("POST", credentials)
  );

  assert.equal(response.status, 201);
  assert.equal(response.body.email, credentials.email);
  assert.ok(response.body._id);
  assert.ok(response.body.token);
  assert.equal(response.body.password, undefined);

  return { credentials, user: response.body };
}

test("Registration stores a hashed password", async () => {
  const { credentials } = await registerFixture();

  const stored = await database.collection("users").findOne({
    email: credentials.email,
  });

  assert.ok(stored);
  assert.notEqual(stored.password, credentials.password);
  assert.equal(
    await bcrypt.compare(credentials.password, stored.password),
    true
  );
});

test("Duplicate registration is rejected", async () => {
  const { credentials } = await registerFixture();

  const response = await request(
    "/api/auth/register",
    jsonOptions("POST", credentials)
  );

  assert.equal(response.status, 400);
});

test("Invalid registration data is rejected", async () => {
  const response = await request(
    "/api/auth/register",
    jsonOptions("POST", {
      name: "",
      email: "invalid",
      password: "123",
    })
  );

  assert.equal(response.status, 400);
  assert.ok(Array.isArray(response.body.errors));
});

test("Valid credentials return a login token", async () => {
  const { credentials, user } = await registerFixture();

  const response = await request(
    "/api/auth/login",
    jsonOptions("POST", {
      email: credentials.email,
      password: credentials.password,
    })
  );

  assert.equal(response.status, 200);
  assert.equal(response.body._id, user._id);
  assert.ok(response.body.token);
  assert.equal(response.body.password, undefined);
});

test("Incorrect password is rejected", async () => {
  const { credentials } = await registerFixture();

  const response = await request(
    "/api/auth/login",
    jsonOptions("POST", {
      email: credentials.email,
      password: "IncorrectPassword123!",
    })
  );

  assert.equal(response.status, 401);
});

test("Invalid JWT is rejected", async () => {
  const response = await request(
    "/api/auth/me",
    jsonOptions("GET", undefined, "invalid-token")
  );

  assert.equal(response.status, 401);
});

test("Authenticated profile excludes the password", async () => {
  const { user } = await registerFixture();

  const response = await request(
    "/api/auth/me",
    jsonOptions("GET", undefined, user.token)
  );

  assert.equal(response.status, 200);
  assert.equal(response.body._id, user._id);
  assert.equal(response.body.password, undefined);
});

test("Profile name can be updated and retrieved", async () => {
  const { user } = await registerFixture();

  const response = await request(
    "/api/auth/profile",
    jsonOptions("PUT", { name: "Updated User" }, user.token)
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.name, "Updated User");

  const profile = await request(
    "/api/auth/me",
    jsonOptions("GET", undefined, user.token)
  );

  assert.equal(profile.status, 200);
  assert.equal(profile.body.name, "Updated User");
});

test("Invalid profile update is rejected", async () => {
  const { user } = await registerFixture();

  const response = await request(
    "/api/auth/profile",
    jsonOptions("PUT", { name: "A" }, user.token)
  );

  assert.equal(response.status, 400);
});

test("Updating profile to another user's email is rejected", async () => {
  const first = await registerFixture();
  const second = await registerFixture();

  const response = await request(
    "/api/auth/profile",
    jsonOptions("PUT", {
      email: second.credentials.email,
    }, first.user.token)
  );

  assert.equal(response.status, 400);
});

test("Password update invalidates old login credentials", async () => {
  const { credentials, user } = await registerFixture();
  const newPassword = "NewTestPassword456!";

  const updated = await request(
    "/api/auth/profile",
    jsonOptions("PUT", { password: newPassword }, user.token)
  );

  assert.equal(updated.status, 200);

  const oldLogin = await request(
    "/api/auth/login",
    jsonOptions("POST", {
      email: credentials.email,
      password: credentials.password,
    })
  );

  assert.equal(oldLogin.status, 401);

  const newLogin = await request(
    "/api/auth/login",
    jsonOptions("POST", {
      email: credentials.email,
      password: newPassword,
    })
  );

  assert.equal(newLogin.status, 200);
  assert.ok(newLogin.body.token);

  const stored = await database.collection("users").findOne({
    email: credentials.email,
  });

  assert.ok(stored);
  assert.notEqual(stored.password, newPassword);
  assert.equal(await bcrypt.compare(newPassword, stored.password), true);
});

function eventPayload(overrides = {}) {
  return {
    title: `Event-${randomUUID()}`,
    description: "Integration test event",
    location: "Kathmandu",
    date: new Date(Date.now() + 86400000 * 7).toISOString(),
    ...overrides,
  };
}

async function createEventFixture(user, overrides = {}) {
  const payload = eventPayload(overrides);

  const response = await request(
    "/api/events",
    jsonOptions("POST", payload, user.token)
  );

  assert.equal(response.status, 201);
  assert.ok(response.body._id);
  assert.equal(response.body.title, payload.title);
  assert.equal(response.body.organizer, user._id);

  return response.body;
}

test("Unauthenticated event creation is rejected", async () => {
  const response = await request(
    "/api/events",
    jsonOptions("POST", eventPayload())
  );

  assert.equal(response.status, 401);
});

test("Event creation requires all mandatory fields", async () => {
  const { user } = await registerFixture();

  const response = await request(
    "/api/events",
    jsonOptions("POST", { title: "Incomplete Event" }, user.token)
  );

  assert.equal(response.status, 400);
});

test("Invalid event date is rejected", async () => {
  const { user } = await registerFixture();

  const response = await request(
    "/api/events",
    jsonOptions("POST", eventPayload({ date: "invalid-date" }), user.token)
  );

  assert.equal(response.status, 400);
});

test("Created event is persisted in MongoDB", async () => {
  const { user } = await registerFixture();
  const event = await createEventFixture(user);

  const stored = await database.collection("events").findOne({
    _id: new mongoose.Types.ObjectId(event._id),
  });

  assert.ok(stored);
  assert.equal(stored.title, event.title);
  assert.equal(stored.organizer.toString(), user._id);
});

test("Event can be retrieved with its organizer information", async () => {
  const { user } = await registerFixture();
  const event = await createEventFixture(user);

  const response = await request(`/api/events/${event._id}`);

  assert.equal(response.status, 200);
  assert.equal(response.body._id, event._id);
  assert.equal(response.body.organizer._id, user._id);
  assert.equal(response.body.organizer.password, undefined);
});

test("Events can be filtered by title and location", async () => {
  const { user } = await registerFixture();
  const prefix = `Filter-${randomUUID()}`;

  const matching = await createEventFixture(user, {
    title: `${prefix}-1`,
    location: "Kathmandu",
  });

  await createEventFixture(user, {
    title: `${prefix}-2`,
    location: "Pokhara",
  });

  const query = new URLSearchParams({
    title: prefix,
    location: "kathmandu",
  });

  const response = await request(`/api/events?${query}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.totalEvents, 1);
  assert.equal(response.body.events[0]._id, matching._id);
});

test("Pagination returns correct totals and event order", async () => {
  const { user } = await registerFixture();
  const prefix = `Pagination-${randomUUID()}`;
  const start = Date.now() + 86400000 * 10;
  const events = [];

  for (let i = 0; i < 3; i++) {
    events.push(await createEventFixture(user, {
      title: `${prefix}-${i}`,
      date: new Date(start + i * 86400000).toISOString(),
    }));
  }

  const first = await request(
    `/api/events?title=${prefix}&page=1&limit=2`
  );

  const second = await request(
    `/api/events?title=${prefix}&page=2&limit=2`
  );

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.body.totalEvents, 3);
  assert.equal(first.body.totalPages, 2);
  assert.equal(first.body.page, 1);
  assert.equal(second.body.page, 2);

  assert.deepEqual(
    first.body.events.map((event) => event._id),
    events.slice(0, 2).map((event) => event._id)
  );

  assert.deepEqual(
    second.body.events.map((event) => event._id),
    [events[2]._id]
  );
});

test("Date range filtering includes the specified boundaries", async () => {
  const { user } = await registerFixture();
  const prefix = `Date-${randomUUID()}`;
  const start = Date.now() + 86400000 * 10;
  const day = 86400000;
  const events = [];

  for (let i = 0; i < 3; i++) {
    events.push(await createEventFixture(user, {
      title: `${prefix}-${i}`,
      date: new Date(start + i * day).toISOString(),
    }));
  }

  const query = new URLSearchParams({
    title: prefix,
    dateFrom: new Date(start + day).toISOString(),
    dateTo: new Date(start + 2 * day).toISOString(),
  });

  const response = await request(`/api/events?${query}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.totalEvents, 2);

  assert.deepEqual(
    response.body.events.map((event) => event._id),
    [events[1]._id, events[2]._id]
  );
});

test("Event owner can update an event", async () => {
  const { user } = await registerFixture();
  const event = await createEventFixture(user);

  const updated = await request(
    `/api/events/${event._id}`,
    jsonOptions("PUT", { title: "Updated Event" }, user.token)
  );

  assert.equal(updated.status, 200);
  assert.equal(updated.body.title, "Updated Event");

  const retrieved = await request(`/api/events/${event._id}`);

  assert.equal(retrieved.status, 200);
  assert.equal(retrieved.body.title, "Updated Event");
});

test("Non-owner cannot update another user's event", async () => {
  const owner = await registerFixture();
  const other = await registerFixture();
  const event = await createEventFixture(owner.user);

  const response = await request(
    `/api/events/${event._id}`,
    jsonOptions("PUT", { title: "Unauthorized Update" }, other.user.token)
  );

  assert.equal(response.status, 403);

  const retrieved = await request(`/api/events/${event._id}`);
  assert.equal(retrieved.status, 200);
  assert.equal(retrieved.body.title, event.title);
});

test("Non-owner cannot delete another user's event", async () => {
  const owner = await registerFixture();
  const other = await registerFixture();
  const event = await createEventFixture(owner.user);

  const response = await request(
    `/api/events/${event._id}`,
    jsonOptions("DELETE", undefined, other.user.token)
  );

  assert.equal(response.status, 403);

  const retrieved = await request(`/api/events/${event._id}`);
  assert.equal(retrieved.status, 200);
});

test("Unauthenticated event updates and deletions are rejected", async () => {
  const { user } = await registerFixture();
  const event = await createEventFixture(user);

  const updated = await request(
    `/api/events/${event._id}`,
    jsonOptions("PUT", { title: "Unauthorized Update" })
  );

  const deleted = await request(
    `/api/events/${event._id}`,
    jsonOptions("DELETE")
  );

  assert.equal(updated.status, 401);
  assert.equal(deleted.status, 401);
});

test("Event owner can delete an event permanently", async () => {
  const { user } = await registerFixture();
  const event = await createEventFixture(user);

  const deleted = await request(
    `/api/events/${event._id}`,
    jsonOptions("DELETE", undefined, user.token)
  );

  assert.equal(deleted.status, 200);

  const retrieved = await request(`/api/events/${event._id}`);
  assert.equal(retrieved.status, 404);

  const stored = await database.collection("events").findOne({
    _id: new mongoose.Types.ObjectId(event._id),
  });

  assert.equal(stored, null);
});

test("Nonexistent valid event ID returns 404", async () => {
  const missingId = new mongoose.Types.ObjectId().toString();
  const response = await request(`/api/events/${missingId}`);

  assert.equal(response.status, 404);
});
