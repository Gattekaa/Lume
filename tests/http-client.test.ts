import assert from "node:assert/strict";
import { test } from "node:test";
import { api, ApiError } from "../src/lib/api/http-client";

test("HTTP requests use the page API and carry participation explicitly without cookies", async (context) => {
  const requests: Array<{ path: string; options: RequestInit }> = [];
  context.mock.method(
    globalThis,
    "fetch",
    async (path: string, options: RequestInit) => {
      requests.push({ path, options });
      return Response.json({ roomId: "room" });
    },
  );

  assert.deepEqual(await api("/rooms/room/resume", { token: "capability" }), {
    roomId: "room",
  });
  assert.equal(requests[0].path, "/api/rooms/room/resume");
  assert.equal(requests[0].options.method, "POST");
  assert.equal(requests[0].options.credentials, "omit");
  assert.equal(
    requests[0].options.body,
    JSON.stringify({ token: "capability" }),
  );
});

test("server failures hide implementation details while public validation errors remain useful", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "PRIVATE_DATABASE_DETAIL" }, { status: 500 }),
  );
  await assert.rejects(api("/rooms", {}), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 500);
    assert.equal(error.message.includes("PRIVATE_DATABASE_DETAIL"), false);
    return true;
  });
  fetch.mock.mockImplementation(async () =>
    Response.json({ error: "Convite inválido." }, { status: 400 }),
  );
  await assert.rejects(api("/invites/invalid"), {
    message: "Convite inválido.",
    status: 400,
  });
});

test("caller cancellation reaches fetch and preserves the abort error", async (context) => {
  const controller = new AbortController();
  const failure = new DOMException("Cancelled", "AbortError");
  context.mock.method(
    globalThis,
    "fetch",
    async (_path: string, options: RequestInit) => {
      assert.ok(options.signal?.aborted);
      throw failure;
    },
  );
  controller.abort();
  await assert.rejects(
    api("/rooms", {}, { signal: controller.signal }),
    (error) => error === failure,
  );
});
