import assert from "node:assert/strict";
import { test } from "node:test";
import type { RoomState } from "../shared/protocol";
import { createSignalHandler } from "../src/lib/media/signaling";
import type { Peer, RoomSocket, Wire } from "../src/lib/media/types";

test("an initial offer can replace a reloaded peer before its introduction arrives", async () => {
  const descriptions: RTCSessionDescriptionInit[] = [];
  const replies: unknown[] = [];
  const previous = {
    generation: "local-old", remoteGeneration: "remote-old",
  } as Peer;
  const replacement = {
    generation: "local-new",
    remoteGeneration: null,
    candidates: [],
    pc: {
      signalingState: "stable",
      remoteDescription: null,
      localDescription: { toJSON: () => ({ type: "answer", sdp: "answer" }) },
      async setRemoteDescription(description: RTCSessionDescriptionInit) {
        descriptions.push(description);
      },
      async setLocalDescription() {},
      getTransceivers: () => [],
    },
  } as unknown as Peer;
  const peers = { current: new Map([["guest", previous]]) };
  let closes = 0;
  const operations: Promise<void>[] = [];
  const receive = createSignalHandler({
    socket: {
      connected: true,
      emit: (_event: string, message: unknown) => replies.push(message),
    } as unknown as RoomSocket,
    selfId: "host",
    roomRef: {
      current: {
        closed: false,
        participants: [{ id: "guest", online: true }],
      } as RoomState,
    },
    peers,
    failedPeers: { current: new Set() },
    isDisposed: () => false,
    closePeer(id) {
      closes++;
      peers.current.delete(id);
    },
    create(id) {
      if (!peers.current.has(id)) peers.current.set(id, replacement);
      return peers.current.get(id)!;
    },
    enqueue: (_id, _peer, operation) => {
      operations.push(operation());
    },
  });
  const offer: Wire = {
    from: "guest", connectionId: "remote-new",
    description: { type: "offer", sdp: "new-offer" },
  };
  receive(offer);
  await Promise.all(operations);
  receive({ from: "guest", connectionId: "remote-new" });
  await Promise.all(operations);
  assert.equal(closes, 1, "a late introduction must keep the replacement peer");
  assert.deepEqual(descriptions, [offer.description]);
  assert.deepEqual(replies, [{
    to: "guest", connectionId: "local-new", replyTo: "remote-new",
    description: { type: "answer", sdp: "answer" },
  }]);
  receive({
    from: "guest", connectionId: "remote-old", replyTo: "local-old",
    description: { type: "answer", sdp: "stale-answer" },
  });
  await Promise.all(operations);
  assert.equal(closes, 1, "a delayed reply cannot replace the new session");
  assert.equal(descriptions.length, 1);
});
