import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  prepareMediaSignals,
  subscribeMediaSignals,
  type IncomingMediaSignal,
} from "../src/lib/media-signals";
const signal = (type: "offer" | "answer" = "offer"): IncomingMediaSignal => ({
  from: "fixture-peer",
  description: { type, sdp: "fixture" },
});
test("SDP received before media subscription survives delayed rendering and effect replay", () => {
  const socket = new EventEmitter(),
    offer = signal(),
    answer = signal("answer"),
    received: IncomingMediaSignal[] = [];
  prepareMediaSignals(socket);
  prepareMediaSignals(socket);
  socket.emit("rtc:signal", offer);
  const stop = subscribeMediaSignals(socket, (value) => received.push(value));
  assert.deepEqual(received, [offer]);
  stop();
  socket.emit("rtc:signal", answer);
  const stop2 = subscribeMediaSignals(socket, (value) => received.push(value));
  assert.deepEqual(received, [offer, answer]);
  stop();
  socket.emit("rtc:signal", offer);
  assert.deepEqual(
    received,
    [offer, answer, offer],
    "old cleanup cannot remove a new subscription",
  );
  stop2();
});
test("disconnect discards stale pending generations and bounded initialization retains SDP before ICE", () => {
  const socket = new EventEmitter();
  prepareMediaSignals(socket);
  socket.emit("rtc:signal", signal());
  socket.emit("disconnect");
  const received: IncomingMediaSignal[] = [];
  const stop = subscribeMediaSignals(socket, (value) => received.push(value));
  assert.equal(received.length, 0);
  stop();
  const offer = signal();
  socket.emit("rtc:signal", offer);
  for (let i = 0; i < 400; i++)
    socket.emit("rtc:signal", {
      from: "fixture-peer",
      candidate: { candidate: "fixture " + i },
    });
  subscribeMediaSignals(socket, (value) => received.push(value));
  assert.equal(received.length, 256);
  assert.equal(received[0], offer);
});
