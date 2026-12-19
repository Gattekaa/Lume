import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeRoomState } from "../src/lib/room-state";
import type { RoomState } from "../shared/protocol";

const room: RoomState = {
  id: "room",
  title: "Sala",
  closed: false,
  revision: 4,
  participants: [],
  messages: [],
  presenterId: null,
  requests: [],
  ownerAwayUntil: null,
  watch: {
    seq: 2,
    content: "test",
    position: 10,
    playing: true,
    buffering: false,
    updatedAt: 100,
  },
};
test("out-of-order distributed snapshots preserve newer room permissions and watch/chat events", () => {
  assert.equal(
    mergeRoomState(room, { ...room, revision: 3, presenterId: "stale" }),
    room,
  );
  const message = {
    id: "message",
    clientId: "client",
    participantId: "guest",
    name: "Guest",
    text: "hi",
    at: 101,
  };
  const merged = mergeRoomState(
    { ...room, messages: [message] },
    { ...room, revision: 5, watch: { ...room.watch, seq: 1 }, messages: [] },
  );
  assert.equal(merged.revision, 5);
  assert.equal(merged.watch.seq, 2);
  assert.deepEqual(merged.messages, [message]);
  assert.equal(
    mergeRoomState(room, { ...room, id: "other", revision: 0 }).id,
    "other",
  );
});
