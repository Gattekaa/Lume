import assert from "node:assert/strict";
import { test } from "node:test";
import { readChannelMessage } from "../src/lib/media/channel-message";

test("peer channel accepts only validated message variants and bounded versions", () => {
  assert.deepEqual(
    readChannelMessage(
      JSON.stringify({ type: "media", screen: "stream", mic: 42 }),
    ),
    { type: "media", screen: "stream", mic: null },
  );
  assert.deepEqual(
    readChannelMessage(
      JSON.stringify({
        type: "playback-applied",
        version: 2,
        status: "applied",
      }),
    ),
    { type: "playback-applied", version: 2, status: "applied" },
  );
  for (const version of [-1, 1.5, 1_000_000_001, "2", null]) {
    assert.equal(
      readChannelMessage(
        JSON.stringify({
          type: "playback-applied",
          version,
          status: "applied",
        }),
      ),
      null,
    );
  }
  assert.equal(
    readChannelMessage(
      JSON.stringify({
        type: "playback-applied",
        version: 2,
        status: "pending",
      }),
    ),
    null,
  );
});

test("malformed or oversized peer data cannot become a playback command", () => {
  for (const payload of [
    undefined,
    42,
    "{",
    "null",
    "[]",
    "x".repeat(1001),
    JSON.stringify({ type: "unknown" }),
    JSON.stringify({
      type: "playback-preferences",
      version: 0,
      preferences: {
        quality: "__proto__",
        frameRate: "auto",
        priority: "motion",
      },
    }),
  ]) {
    assert.equal(readChannelMessage(payload), null);
  }
});
