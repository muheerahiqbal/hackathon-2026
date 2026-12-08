import assert from "node:assert/strict";
import { test } from "node:test";
import app from "../app.js";
import { getDemoAccess } from "../controllers/demoAccessController.js";

test("demo access endpoint returns credentials without caching while active", async function () {
  const originalEnvironment = saveDemoEnvironment();
  process.env.DEMO_ADMIN_EMAIL = "demo-admin@example.invalid";
  process.env.DEMO_ADMIN_PASSWORD = "test-only-value";
  process.env.DEMO_ACCESS_EXPIRES_AT = new Date(Date.now() + 60000).toISOString();

  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/demo-access`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, "active");
    assert.equal(body.email, "demo-admin@example.invalid");
    assert.equal(body.password, "test-only-value");
    assert.ok(body.remainingMs > 0);
    assert.equal(response.headers.get("cache-control"), "no-store, no-cache, private, max-age=0");
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    restoreDemoEnvironment(originalEnvironment);
  }
});

test("expired demo access never returns credential values", function () {
  const originalEnvironment = saveDemoEnvironment();
  process.env.DEMO_ADMIN_EMAIL = "demo-admin@example.invalid";
  process.env.DEMO_ADMIN_PASSWORD = "test-only-value";
  process.env.DEMO_ACCESS_EXPIRES_AT = new Date(Date.now() - 1000).toISOString();

  try {
    const response = createResponse();
    getDemoAccess({}, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, { status: "expired" });
    assert.equal(response.headers["Cache-Control"], "no-store, no-cache, private, max-age=0");
  } finally {
    restoreDemoEnvironment(originalEnvironment);
  }
});

test("demo access fails closed when credentials are not configured", function () {
  const originalEnvironment = saveDemoEnvironment();
  process.env.DEMO_ADMIN_EMAIL = "demo-admin@example.invalid";
  delete process.env.DEMO_ADMIN_PASSWORD;
  process.env.DEMO_ACCESS_EXPIRES_AT = new Date(Date.now() + 60000).toISOString();

  try {
    const response = createResponse();
    getDemoAccess({}, response);

    assert.equal(response.statusCode, 503);
    assert.deepEqual(response.body, {
      status: "unavailable",
      message: "Demo Access is not configured",
    });
    assert.equal(JSON.stringify(response.body).includes("demo-admin@example.invalid"), false);
  } finally {
    restoreDemoEnvironment(originalEnvironment);
  }
});

function createResponse() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    set: function (name, value) {
      this.headers[name] = value;
      return this;
    },
    status: function (statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json: function (body) {
      this.body = body;
      return this;
    },
  };
}

function saveDemoEnvironment() {
  return {
    email: process.env.DEMO_ADMIN_EMAIL,
    password: process.env.DEMO_ADMIN_PASSWORD,
    expiresAt: process.env.DEMO_ACCESS_EXPIRES_AT,
  };
}

function restoreDemoEnvironment(originalEnvironment) {
  if (originalEnvironment.email === undefined) delete process.env.DEMO_ADMIN_EMAIL;
  else process.env.DEMO_ADMIN_EMAIL = originalEnvironment.email;
  if (originalEnvironment.password === undefined) delete process.env.DEMO_ADMIN_PASSWORD;
  else process.env.DEMO_ADMIN_PASSWORD = originalEnvironment.password;
  if (originalEnvironment.expiresAt === undefined) delete process.env.DEMO_ACCESS_EXPIRES_AT;
  else process.env.DEMO_ACCESS_EXPIRES_AT = originalEnvironment.expiresAt;
}
