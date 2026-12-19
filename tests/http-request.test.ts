import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../server/http/errors";
import {
  readJson,
  requestAddress,
  requireAllowedOrigin,
} from "../server/http/request";

const endpoint = "http://localhost:3000/api/rooms";

test("HTTP limits use trusted platform/local addresses and ignore spoofed forwarding headers", () => {
  const request = new Request(endpoint, {
    headers: {
      "x-forwarded-for": "203.0.113.11",
      "x-real-ip": "203.0.113.12",
      "x-lume-client-ip": "127.0.0.1",
      "x-vercel-forwarded-for": "198.51.100.24",
    },
  });
  assert.equal(requestAddress(request, {}), "unknown");
  assert.equal(requestAddress(request, { VERCEL: "1" }), "198.51.100.24");
  assert.equal(
    requestAddress(request, { LUME_LOCAL_SERVER: "1" }),
    "127.0.0.1",
  );
  const invalid = new Request(endpoint, {
    headers: { "x-vercel-forwarded-for": "evil, 198.51.100.24" },
  });
  assert.equal(requestAddress(invalid, { VERCEL: "1" }), "unknown");
});

test("HTTP accepts same-origin and configured LAN pages without granting CORS to outsiders", () => {
  for (const origin of ["http://localhost:3000", "http://192.168.1.31:3000"])
    assert.doesNotThrow(() =>
      requireAllowedOrigin(
        new Request(endpoint, { headers: { Origin: origin } }),
        "http://192.168.1.31:3000",
      ),
    );
  assert.throws(
    () =>
      requireAllowedOrigin(
        new Request(endpoint, { headers: { Origin: "https://evil.example" } }),
      ),
    (error: unknown) => error instanceof HttpError && error.status === 403,
  );
  assert.doesNotThrow(() => requireAllowedOrigin(new Request(endpoint)));
});

test("bounded JSON reader rejects streamed oversized bodies even when content length is absent", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(new Uint8Array(9000));
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: stream,
    duplex: "half",
  } as RequestInit);
  await assert.rejects(
    readJson(request),
    (error: unknown) => error instanceof HttpError && error.status === 413,
  );
  assert.equal(cancelled, true);
});

test("JSON reader distinguishes malformed data, unsupported content and empty creation requests", async () => {
  assert.deepEqual(
    await readJson(new Request(endpoint, { method: "POST" })),
    {},
  );
  assert.deepEqual(
    await readJson(
      new Request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: '{"name":"Olá"}',
      }),
    ),
    { name: "Olá" },
  );
  await assert.rejects(
    readJson(
      new Request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      }),
    ),
    (error: unknown) => error instanceof HttpError && error.status === 400,
  );
  await assert.rejects(
    readJson(
      new Request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "{}",
      }),
    ),
    (error: unknown) => error instanceof HttpError && error.status === 415,
  );
});
