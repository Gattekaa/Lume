import assert from "node:assert/strict";
import { test } from "node:test";
import { createChannelBinder } from "../src/lib/media/channel";
import type { Peer } from "../src/lib/media/types";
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

test("a reloaded receiver requests current stream metadata after its channel listener is ready", () => {
  let announcements = 0;
  const sent: unknown[] = [];
  const peer = {} as Peer;
  const channel = {
    readyState: "open",
    send(payload: string) {
      sent.push(JSON.parse(payload));
    },
    onmessage: null,
    onopen: null,
  } as unknown as RTCDataChannel;
  const bind = createChannelBinder({
    id: "presenter",
    peer,
    peers: { current: new Map([["presenter", peer]]) },
    roomRef: { current: null },
    announce() {
      announcements++;
    },
    isDisposed: () => false,
    publishStreams: () => {},
    onPlaybackApplied: () => {},
  });
  bind(channel);
  assert.equal(
    announcements, 1, "binding an already-open channel sends local state",
  );
  assert.deepEqual(sent, [{ type: "media-ready" }]);
  channel.onmessage!(
    new MessageEvent("message", {
      data: JSON.stringify({ type: "media-ready" }),
    }),
  );
  assert.equal(
    announcements, 2, "the remote ready message requests a fresh snapshot",
  );
  assert.equal(
    sent.length, 1, "answering a ready message does not create a request loop",
  );
});
