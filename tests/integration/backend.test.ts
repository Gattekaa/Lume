import { testSql } from "./test-database";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { createTestApp as createBackend } from "./test-app";
import { REALTIME_PATH } from "../../shared/endpoints";
import type { ClientEvents, ServerEvents } from "../../shared/protocol";
const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(
  databaseUrl,
  "Defina TEST_DATABASE_URL com um banco descartável para executar os testes de integração.",
);
test("real PostgreSQL: authority, invitations, concurrent admission without participant cap, chat dedup, sync and reconnect", async () => {
  const backend = await createBackend({ databaseUrl: databaseUrl! });
  await new Promise<void>((resolve) =>
    backend.http.listen(0, "127.0.0.1", resolve),
  );
  const address = backend.http.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const sockets: Socket<ServerEvents, ClientEvents>[] = [];
  const states = new Map<
    Socket<ServerEvents, ClientEvents>,
    import("../../shared/protocol").RoomState
  >();
  async function req(path: string, data?: unknown) {
    return fetch(base + path, {
      method: data === undefined ? "GET" : "POST",
      headers: {
        "content-type": "application/json",
        Origin: "http://localhost:3000",
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }
  async function json(path: string, data?: unknown) {
    const r = await req(path, data);
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  }
  async function connect(roomId: string, token: string) {
    const s = io(base, {
      path: REALTIME_PATH,
      addTrailingSlash: false,
      transports: ["websocket"],
      extraHeaders: { Origin: "http://localhost:3000" },
      reconnection: false,
    });
    sockets.push(s);
    s.on("room:state", (state) => states.set(s, state));
    await new Promise<void>((resolve, reject) => {
      s.once("connect", resolve);
      s.once("connect_error", reject);
    });
    const result = await s
      .timeout(3000)
      .emitWithAck("room:join", { roomId, token });
    assert.equal(result.ok, true);
    return s;
  }
  try {
    const created = await json("/rooms", {});
    const defaults = await testSql.query(
      "SELECT r.title,p.name FROM rooms r JOIN participations p ON p.room_id=r.id WHERE r.id=$1",
      [created.roomId],
    );
    assert.deepEqual(defaults.rows[0], {
      title: "Sala privada",
      name: "Anfitrião",
    });
    // Concurrent first socket joins exercise shared in-flight room loading.
    let owner: Socket<ServerEvents, ClientEvents>;
    const joins = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        req(`/invites/${created.invite}/join`, {}),
      ),
    );
    assert.equal(
      joins.filter((r) => r.status === 200).length,
      5,
      "all five concurrent guests enter beyond the former four-person cap",
    );
    const guests = await Promise.all(
      joins.filter((r) => r.status === 200).map((r) => r.json()),
    );
    const names = await testSql.query(
      "SELECT name FROM participations WHERE room_id=$1 AND role='guest'",
      [created.roomId],
    );
    assert.equal(
      new Set(names.rows.map((p) => p.name)).size,
      5,
      "automatic guest labels remain distinct under concurrent admission",
    );
    const connected = await Promise.all([
      connect(created.roomId, created.token),
      ...guests.map((g) => connect(created.roomId, g.token)),
    ]);
    owner = connected[0];
    const guest = connected.at(-1)!;
    const guestCredential = guests.at(-1)!;
    await new Promise((resolve) =>
      owner.emit("clock:ping", Date.now(), resolve),
    );
    assert.equal(
      states.get(owner)?.participants.filter((p) => p.online).length,
      6,
      "all six participants connect and appear in the authoritative state",
    );
    const attempt = {
      connectionId: randomUUID(),
      replyTo: randomUUID(),
      restart: randomUUID(),
    };
    const forwarded = new Promise<any>((resolve) =>
      owner.once("rtc:signal", resolve),
    );
    guest.emit("rtc:signal", { to: created.participantId, ...attempt });
    const relay = await forwarded;
    assert.equal(relay.from, guestCredential.participantId);
    assert.deepEqual(
      {
        connectionId: relay.connectionId,
        replyTo: relay.replyTo,
        restart: relay.restart,
      },
      attempt,
      "authenticated signaling preserves retry generation fields",
    );
    assert.equal(
      (await guest.timeout(3000).emitWithAck("room:close")).ok,
      false,
    );
    assert.equal(
      (
        await guest.timeout(3000).emitWithAck("present:grant", {
          participantId: guestCredential.participantId,
        })
      ).ok,
      false,
    );
    assert.equal(
      (
        await owner.timeout(3000).emitWithAck("present:grant", {
          participantId: created.participantId,
        })
      ).ok,
      true,
    );
    const receivedMessage = new Promise<any>((resolve) =>
      owner.once("chat:message", resolve),
    );
    const m = await guest.timeout(3000).emitWithAck("chat:send", {
      clientId: "same",
      text: "Olá <script>alert(1)</script>",
    });
    assert.equal(m.ok, true);
    const delivered = await receivedMessage;
    assert.equal(delivered.text, "Olá <script>alert(1)</script>");
    const duplicate = await guest
      .timeout(3000)
      .emitWithAck("chat:send", { clientId: "same", text: "Different" });
    assert.deepEqual(duplicate, m);
    const db = await testSql.query(
      "SELECT count(*)::int AS n FROM messages WHERE room_id=$1",
      [created.roomId],
    );
    assert.equal(db.rows[0].n, 1);
    assert.equal(
      (
        await guest.timeout(3000).emitWithAck("chat:send", {
          clientId: "too-long",
          text: "x".repeat(2001),
        })
      ).ok,
      false,
    );
    const state = {
      content: "test",
      position: 10,
      playing: true,
      buffering: false,
      clientId: "watch1",
    };
    assert.equal(
      (await guest.timeout(3000).emitWithAck("watch:update", state)).ok,
      false,
    );
    const receivedSync = new Promise<any>((resolve) =>
      guest.once("watch:state", resolve),
    );
    const update = await owner.timeout(3000).emitWithAck("watch:update", state);
    assert.equal(update.ok, true);
    assert.deepEqual(await receivedSync, update.ok ? update.data : null);
    assert.deepEqual(
      await owner.timeout(3000).emitWithAck("watch:update", state),
      update,
    );
    const rotate = await owner.timeout(3000).emitWithAck("invite:rotate");
    assert.equal(rotate.ok, true);
    assert.equal((await req(`/invites/${created.invite}`)).status, 400);
    guest.disconnect();
    await new Promise((r) => setTimeout(r, 50));
    const reconnected = await connect(created.roomId, guestCredential.token);
    assert.equal(
      (
        await reconnected
          .timeout(3000)
          .emitWithAck("chat:send", { clientId: "same", text: "repeat" })
      ).ok,
      true,
    );
    assert.equal(
      (
        await owner.timeout(3000).emitWithAck("member:remove", {
          participantId: guestCredential.participantId,
        })
      ).ok,
      true,
    );
    assert.equal(
      (
        await req(`/rooms/${created.roomId}/resume`, {
          token: guestCredential.token,
        })
      ).status,
      400,
    );
    const stranger = await req(`/rooms/${created.roomId}/resume`, {
      token: created.invite,
    });
    assert.equal(stranger.status, 400, "invite does not confer owner rights");
    const closed = new Promise<void>((resolve) =>
      owner.once("room:removed", () => resolve()),
    );
    assert.equal(
      (await owner.timeout(3000).emitWithAck("room:close")).ok,
      true,
    );
    await closed;
    assert.equal(
      (await req(`/invites/${rotate.ok ? rotate.data.invite : ""}`)).status,
      400,
    );
    const leavingRoom = await json("/rooms", {
      title: "Leave ACK",
      name: "Host",
    });
    const leavingOwner = await connect(leavingRoom.roomId, leavingRoom.token);
    const leavingGuestCredentials = await json(
      `/invites/${leavingRoom.invite}/join`,
      { name: "Leaving" },
    );
    const leavingGuest = await connect(
      leavingRoom.roomId,
      leavingGuestCredentials.token,
    );
    assert.equal(
      (await leavingGuest.timeout(3000).emitWithAck("room:leave")).ok,
      true,
      "guest leave ACK arrives before disconnect",
    );
    assert.equal(
      (await leavingOwner.timeout(3000).emitWithAck("room:leave")).ok,
      true,
      "owner leave ACK arrives before disconnect",
    );
    const expired = await json("/rooms", { title: "Expired", name: "Host" });
    await testSql.query(
      "UPDATE invites SET expires_at=now()-interval '1 second' WHERE room_id=$1",
      [expired.roomId],
    );
    assert.equal(
      (await req(`/invites/${expired.invite}/join`, { name: "Guest" })).status,
      400,
    );
    for (const path of [
      "/auth/register",
      "/auth/login",
      "/auth/logout",
      `/rooms/${created.roomId}/owner`,
    ])
      assert.equal(
        (await req(path, {})).status,
        404,
        "account endpoints removed",
      );
    for (const path of ["/auth/me"])
      assert.equal(
        (await req(path)).status,
        404,
        "no account or room history API",
      );
    for (const table of [
      "rooms",
      "invites",
      "participations",
      "messages",
      "sessions",
    ]) {
      const idColumn = table === "rooms" ? "id" : "room_id";
      const result = await testSql.query(
        `SELECT count(*)::int AS n FROM ${table} WHERE ${idColumn}=$1`,
        [created.roomId],
      );
      assert.equal(
        result.rows[0].n,
        0,
        "closing a room removes its session data",
      );
    }
    assert.equal(
      (await req("/rooms")).status,
      405,
      "room creation only accepts POST",
    );
    const cookieFree = await req("/rooms", {});
    assert.equal(
      cookieFree.headers.get("set-cookie"),
      null,
      "anonymous creation does not set identity cookies",
    );
    assert.equal(
      (await req(`/rooms/${created.roomId}/resume`, { token: created.token }))
        .status,
      400,
      "closed room owner token cannot be recovered",
    );
    assert.equal(
      (
        await fetch(base + "/rooms", {
          method: "POST",
          headers: {
            Origin: "https://evil.example",
            "content-type": "application/json",
          },
          body: JSON.stringify({ title: "x", name: "x" }),
        })
      ).status,
      403,
    );
  } finally {
    for (const s of sockets) s.disconnect();
    await backend.close();
  }
});

test("explicit localhost and LAN origins work over HTTP and Socket.IO; unlisted origins stay rejected", async () => {
  const origins = [
    "http://localhost:3000",
    "http://192.168.1.31:3000",
    "http://192.168.1.39:3000",
  ];
  const backend = await createBackend({
    databaseUrl: databaseUrl!,
    origin: origins.join(","),
  });
  await new Promise<void>((resolve) =>
    backend.http.listen(0, "127.0.0.1", resolve),
  );
  const base = `http://127.0.0.1:${(backend.http.address() as { port: number }).port}`;
  const sockets: Socket[] = [];
  try {
    for (const origin of [
      ...origins,
      "http://192.168.1.32:3000",
      "https://unlisted.example",
    ]) {
      const response = await fetch(base + "/health", {
        headers: { Origin: origin },
      });
      const allowed = origins.includes(origin);
      assert.equal(response.status, allowed ? 200 : 403);
      assert.equal(response.headers.get("access-control-allow-origin"), null);
      const socket = io(base, {
        path: REALTIME_PATH,
        transports: ["websocket"],
        extraHeaders: { Origin: origin },
        reconnection: false,
        timeout: 2000,
      });
      sockets.push(socket);
      const connected = await new Promise<boolean>((resolve) => {
        socket.once("connect", () => resolve(true));
        socket.once("connect_error", () => resolve(false));
      });
      assert.equal(connected, allowed);
      socket.disconnect();
    }
  } finally {
    for (const socket of sockets) socket.disconnect();
    await backend.close();
  }
});
