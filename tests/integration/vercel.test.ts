import { testSql } from "./test-database";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createTestApp as createBackend } from "./test-app";
import { REALTIME_PATH } from "../../shared/endpoints";
import { createVercelRealtimeServer, realtimeDrainMarginMs } from "../../server/vercel";
import type { RoomState } from "../../shared/protocol";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Defina TEST_DATABASE_URL com um banco descartável.");
const origin = "http://localhost:3000";
async function listen(server: import("node:http").Server) {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return "http://127.0.0.1:" + (server.address() as { port: number }).port;
}
async function eventually(check: () => boolean | Promise<boolean>) {
  for (let i = 0; i < 150; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail("Distributed event/state did not converge");
}

test("Vercel-shaped endpoint shares authority, chat, SDP and watch across instances, survives reconnect and closes remotely", async () => {
  const first = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    maintenanceInterval: 60000,
  });
  const second = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    maintenanceInterval: 60000,
  });
  const lifetimes: Promise<void>[] = [];
  const wrapped = createVercelRealtimeServer(
    () => Promise.resolve(second),
    { keepAlive(task) { lifetimes.push(task); } },
  );
  const sockets: Socket[] = [],
    states = new Map<Socket, RoomState>();
  const a = await listen(first.http),
    b = await listen(second.http),
    realtime = await listen(wrapped);
  async function req(base: string, path: string, body?: unknown) {
    const res = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "X-Forwarded-For": "198.51.100.84",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.equal(res.status, 200, await res.clone().text());
    return res.json();
  }
  async function connect(base: string, credential: any, path = REALTIME_PATH) {
    const socket = io(base, {
      path,
      addTrailingSlash: false,
      transports: ["websocket"],
      extraHeaders: { Origin: origin },
      reconnection: false,
    });
    sockets.push(socket);
    socket.on("room:state", (state) => states.set(socket, state));
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    const joined = await socket.timeout(3000).emitWithAck("room:join", {
      roomId: credential.roomId,
      token: credential.token,
    });
    assert.equal(joined.ok, true);
    return socket;
  }
  try {
    const owner = await req(a, "/rooms", {});
    const guest = await req(b, "/invites/" + owner.invite + "/join", {});
    const host = await connect(a, owner),
      viewer = await connect(realtime, guest);
    assert.ok(lifetimes.length > 0, "upgrades retain their disconnect work");
    await eventually(
      () =>
        states.get(host)?.participants.filter((p) => p.online).length === 2 &&
        states.get(viewer)?.participants.filter((p) => p.online).length === 2,
    );
    const receivedChat = new Promise<any>((resolve) =>
      host.once("chat:message", resolve),
    );
    assert.equal(
      (
        await viewer.timeout(3000).emitWithAck("chat:send", {
          clientId: "distributed",
          text: "Across functions",
        })
      ).ok,
      true,
    );
    assert.equal((await receivedChat).text, "Across functions");
    const signals = new Promise<any>((resolve) =>
      viewer.once("rtc:signal", resolve),
    );
    const connectionId = randomUUID();
    host.emit("rtc:signal", {
      to: guest.participantId,
      connectionId,
      description: { type: "offer", sdp: "x".repeat(12000) },
    });
    const signal = await signals;
    assert.equal(signal.from, owner.participantId);
    assert.equal(signal.connectionId, connectionId);
    assert.equal(
      signal.description.sdp.length,
      12000,
      "SDP larger than NOTIFY payload uses attachments",
    );
    assert.equal(
      (
        await viewer
          .timeout(3000)
          .emitWithAck("present:grant", { participantId: guest.participantId })
      ).ok,
      false,
    );
    assert.equal(
      (
        await host
          .timeout(3000)
          .emitWithAck("present:grant", { participantId: owner.participantId })
      ).ok,
      true,
    );
    await eventually(
      () => states.get(viewer)?.presenterId === owner.participantId,
    );
    const watch = {
      clientId: "watch-persisted",
      content: "test",
      position: 23,
      playing: true,
      buffering: false,
    };
    const update = await host.timeout(3000).emitWithAck("watch:update", watch);
    assert.equal(update.ok, true);
    // Function shutdown closes the transport, not an explicit room leave.
    host.io.engine.close();
    await eventually(
      () => states.get(viewer)?.participants.some(
        (participant) =>
          participant.id === owner.participantId && !participant.online,
      ) === true,
    );
    assert.equal(
      states.get(viewer)?.presenterId,
      owner.participantId,
      "signaling disconnect preserves the presentation grant during the reconnect grace period",
    );
    await first.close();
    const resumed = await req(b, "/rooms/" + owner.roomId + "/resume", {
      token: owner.token,
    });
    const replacement = await connect(realtime, resumed, "/api/realtime");
    await eventually(
      () => states.get(replacement)?.presenterId === owner.participantId,
    );
    assert.equal(states.get(replacement)?.watch.position, 23);
    assert.equal(
      states.get(replacement)?.messages.at(-1)?.text,
      "Across functions",
    );
    assert.deepEqual(
      await replacement.timeout(3000).emitWithAck("watch:update", watch),
      update,
      "idempotency persists after changing Function",
    );
    const rotated = await replacement
      .timeout(3000)
      .emitWithAck("invite:rotate");
    assert.equal(rotated.ok, true);
    assert.equal(
      (
        await fetch(b + "/invites/" + owner.invite, {
          headers: { Origin: origin },
        })
      ).status,
      400,
    );
    const outsider = { ...guest, participantId: randomUUID() };
    replacement.emit("rtc:signal", {
      to: outsider.participantId,
      description: { type: "offer", sdp: "never routed" },
    });
    assert.equal(
      (
        await replacement
          .timeout(3000)
          .emitWithAck("member:remove", { participantId: guest.participantId })
      ).ok,
      true,
    );
    await eventually(() => !viewer.connected);
    assert.equal(
      (
        await fetch(b + "/rooms/" + owner.roomId + "/resume", {
          method: "POST",
          headers: { Origin: origin, "Content-Type": "application/json" },
          body: JSON.stringify({ token: guest.token }),
        })
      ).status,
      400,
    );
    assert.equal(
      (await replacement.timeout(3000).emitWithAck("room:leave")).ok,
      true,
    );
    assert.equal(
      (await testSql.query("SELECT 1 FROM rooms WHERE id=$1", [owner.roomId]))
        .rowCount,
      0,
    );
    assert.equal(
      (await fetch(b + "/cleanup")).status,
      401,
      "cleanup is not public",
    );
  } finally {
    for (const socket of sockets) socket.disconnect();
    if (first.http.listening) await first.close();
    await new Promise<void>((resolve) => wrapped.close(() => resolve()));
    await Promise.all(lifetimes);
    await second.close();
  }
});

test("abrupt Function death expires presence and presentation leases without its disconnect handler", async () => {
  const backend = await createBackend({ databaseUrl: databaseUrl!, origin });
  const base = await listen(backend.http);
  let owner: any;
  try {
    const res = await fetch(base + "/rooms", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "X-Forwarded-For": "198.51.100.85",
      },
      body: "{}",
    });
    owner = await res.json();
    await testSql.query(
      "UPDATE participations SET socket_id='dead-function',connected_until=now()-interval '1 second',expires_at=now()+interval '1 minute' WHERE id=$1",
      [owner.participantId],
    );
    await testSql.query("UPDATE rooms SET runtime=$2 WHERE id=$1", [
      owner.roomId,
      JSON.stringify({
        presenterId: owner.participantId,
        requests: [],
        seen: [],
        watch: {
          seq: 0,
          content: "test",
          position: 0,
          playing: false,
          buffering: false,
          updatedAt: 0,
        },
      }),
    ]);
    await backend.cleanup();
    const p = await testSql.query(
      "SELECT socket_id FROM participations WHERE id=$1",
      [owner.participantId],
    );
    assert.equal(p.rows[0].socket_id, null);
    const r = await testSql.query("SELECT runtime FROM rooms WHERE id=$1", [
      owner.roomId,
    ]);
    assert.equal(r.rows[0].runtime.presenterId, null);
    await testSql.query(
      "UPDATE participations SET expires_at=now()-interval '1 second' WHERE id=$1",
      [owner.participantId],
    );
    await backend.cleanup();
    assert.equal(
      (await testSql.query("SELECT 1 FROM rooms WHERE id=$1", [owner.roomId]))
        .rowCount,
      0,
    );
  } finally {
    if (owner?.roomId)
      await testSql.query("DELETE FROM rooms WHERE id=$1", [owner.roomId]);
    await backend.close();
  }
});

test("realtime Function serves no HTTP API and closes failed upgrades without crashing", async () => {
  const server = createVercelRealtimeServer(() => {
    throw new Error("Missing configuration fixture");
  });
  const base = await listen(server);
  const socket = io(base, {
    path: REALTIME_PATH,
    transports: ["websocket"],
    extraHeaders: { Origin: origin },
    reconnection: false,
    autoConnect: false,
    timeout: 1500,
  });
  try {
    const response = await fetch(base + "/api/health");
    assert.equal(response.status, 404);
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", () => reject(new Error("Unexpected connection")));
      socket.once("connect_error", () => resolve());
      socket.connect();
    });
    assert.equal(socket.connected, false);
  } finally {
    socket.disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("HTTP cleanup broadcasts expiry and disconnects clients attached to a separate realtime instance", async () => {
  const api = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    cronSecret: "cleanup-fixture-only",
    maintenanceInterval: 60000,
  });
  const realtime = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    maintenanceInterval: 60000,
  });
  const apiBase = await listen(api.http);
  const realtimeBase = await listen(realtime.http);
  const socket = io(realtimeBase, {
    path: REALTIME_PATH,
    transports: ["websocket"],
    extraHeaders: { Origin: origin },
    reconnection: false,
    autoConnect: false,
  });
  let roomId: string | undefined;
  try {
    const created = await fetch(apiBase + "/rooms", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(created.status, 200);
    const owner = await created.json();
    roomId = owner.roomId;
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
      socket.connect();
    });
    assert.equal(
      (
        await socket.timeout(3000).emitWithAck("room:join", {
          roomId: owner.roomId,
          token: owner.token,
        })
      ).ok,
      true,
    );
    const removed = new Promise<string>((resolve) =>
      socket.once("room:removed", resolve),
    );
    await testSql.query(
      "UPDATE rooms SET created_at=now()-interval '25 hours' WHERE id=$1",
      [owner.roomId],
    );
    const cleaned = await fetch(apiBase + "/cleanup", {
      headers: { Authorization: "Bearer cleanup-fixture-only" },
    });
    assert.equal(cleaned.status, 200);
    const reason = await Promise.race([
      removed,
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () =>
            reject(new Error("HTTP cleanup did not notify the remote client")),
          3000,
        );
        timer.unref();
      }),
    ]);
    assert.equal(reason, "A sessão expirou.");
    await eventually(() => !socket.connected);
    assert.equal(
      (await testSql.query("SELECT 1 FROM rooms WHERE id=$1", [owner.roomId]))
        .rowCount,
      0,
    );
  } finally {
    socket.disconnect();
    if (roomId) await testSql.query("DELETE FROM rooms WHERE id=$1", [roomId]);
    await api.close();
    await realtime.close();
  }
});

test("socket rotation drains database work before the deadline and permits resuming the same participation", async () => {
  const backend = await createBackend({ databaseUrl: databaseUrl!, origin });
  const api = await listen(backend.http);
  const lifetimes: Promise<void>[] = [];
  const wrapper = createVercelRealtimeServer(
    () => Promise.resolve(backend),
    {
      keepAlive(task) { lifetimes.push(task); },
      deadline: () => new Date(Date.now() + realtimeDrainMarginMs + 1500),
    },
  );
  const endpoint = await listen(wrapper);
  const sockets: Socket[] = [];
  let roomId: string | undefined;
  async function connect(base: string, owner: { roomId: string; token: string }) {
    const socket = io(base, {
      path: REALTIME_PATH,
      addTrailingSlash: false,
      transports: ["websocket"],
      extraHeaders: { Origin: origin },
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    const joined = await socket.timeout(3000).emitWithAck("room:join", {
      roomId: owner.roomId, token: owner.token,
    });
    assert.equal(joined.ok, true);
    return socket;
  }
  try {
    const response = await fetch(api + "/rooms", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(response.status, 200);
    const owner = await response.json();
    roomId = owner.roomId;
    const first = await connect(endpoint, owner);
    await new Promise<void>((resolve) => first.once("disconnect", () => resolve()));
    await Promise.all(lifetimes);
    assert.equal(lifetimes.length, 1);
    const state = await backend.db.participation.findUniqueOrThrow({
      where: { id: owner.participantId },
    });
    assert.equal(state.socketId, null, "disconnect work finished before suspension");
    const resumed = await connect(api, owner);
    assert.equal((await resumed.timeout(3000).emitWithAck("room:leave")).ok, true);
  } finally {
    for (const socket of sockets) socket.disconnect();
    await new Promise<void>((resolve) => wrapper.close(() => resolve()));
    await Promise.all(lifetimes);
    if (roomId) await backend.db.room.deleteMany({ where: { id: roomId } });
    await backend.close();
  }
});
