import { testSql } from "./test-database";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { io, type Socket } from "socket.io-client";
import { createTestApp as createBackend } from "./test-app";
import { REALTIME_PATH } from "../../shared/endpoints";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Defina TEST_DATABASE_URL com um banco descartável.");
const origin = "http://localhost:3000";
async function listen(backend: Awaited<ReturnType<typeof createBackend>>) {
  await new Promise<void>((resolve) =>
    backend.http.listen(0, "127.0.0.1", resolve),
  );
  return (
    "http://127.0.0.1:" + (backend.http.address() as { port: number }).port
  );
}
async function totals(backend: Awaited<ReturnType<typeof createBackend>>) {
  const row = (
    await testSql.query(`SELECT coalesce(sum(rooms_created),0) AS created,coalesce(sum(rooms_closed),0) AS closed,
  coalesce(sum(closed_room_duration_ms),0) AS duration,coalesce(sum(participants_joined),0) AS participants,
  coalesce(max(peak_room_participants),0) AS peak,coalesce(sum(messages_sent),0) AS messages,
  coalesce(sum(screen_share_ms),0) AS sharing FROM usage_daily`)
  ).rows[0];
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, Number(value)]),
  );
}

test("daily aggregates survive room deletion, count accepted usage once across instances and contain no chat or identifiers", async () => {
  const a = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    maintenanceInterval: 60000,
  });
  const b = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    maintenanceInterval: 60000,
  });
  const endpoints = [await listen(a), await listen(b)],
    sockets: Socket[] = [];
  let owner: any;
  async function post(node: number, path: string, body: unknown) {
    const res = await fetch(endpoints[node] + path, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "X-Forwarded-For": "198.51.100.171",
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 200, await res.clone().text());
    return res.json();
  }
  async function connect(node: number, credential: any) {
    const socket = io(endpoints[node], {
      path: REALTIME_PATH,
      transports: ["websocket"],
      extraHeaders: { Origin: origin },
      reconnection: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    assert.equal(
      (
        await socket.timeout(3000).emitWithAck("room:join", {
          roomId: credential.roomId,
          token: credential.token,
        })
      ).ok,
      true,
    );
    return socket;
  }
  async function screen(socket: Socket, active: boolean) {
    return socket.timeout(3000).emitWithAck("screen:status", { active });
  }
  try {
    const before = await totals(a);
    owner = await post(0, "/rooms", {
      title: "PRIVATE_ROOM_TITLE",
      name: "PRIVATE_HOST_NAME",
    });
    const guest = await post(1, `/invites/${owner.invite}/join`, {
      name: "PRIVATE_GUEST_NAME",
    });
    await post(0, `/invites/${owner.invite}/join`, {}); // Invitation reservation is not attendance.
    const [host, viewer] = await Promise.all([
      connect(0, owner),
      connect(1, guest),
    ]);
    let after = await totals(a);
    assert.equal(after.created - before.created, 1);
    assert.equal(after.participants - before.participants, 2);
    assert.equal(after.peak, Math.max(before.peak, 2));
    const replacement = await connect(0, guest);
    after = await totals(a);
    assert.equal(
      after.participants - before.participants,
      2,
      "takeover/reconnect is not a new participant",
    );
    const text = "PRIVATE_CHAT_CONTENT_" + randomUUID();
    const message = { clientId: randomUUID(), text };
    assert.equal(
      (await replacement.timeout(3000).emitWithAck("chat:send", message)).ok,
      true,
    );
    assert.equal(
      (await replacement.timeout(3000).emitWithAck("chat:send", message)).ok,
      true,
    );
    assert.equal(
      (
        await replacement
          .timeout(3000)
          .emitWithAck("chat:send", { clientId: randomUUID(), text: " " })
      ).ok,
      false,
    );
    assert.equal(
      (await totals(a)).messages - before.messages,
      1,
      "retries and rejected messages do not inflate usage",
    );
    assert.equal(
      (await screen(replacement, true)).ok,
      false,
      "an unauthorized viewer cannot report a capture",
    );
    assert.equal(
      (
        await host
          .timeout(3000)
          .emitWithAck("present:grant", { participantId: owner.participantId })
      ).ok,
      true,
    );
    assert.equal(
      (await totals(a)).sharing - before.sharing,
      0,
      "authorization alone is not a screen capture",
    );
    assert.equal((await screen(host, true)).ok, true);
    const started = (
      await testSql.query(
        "SELECT usage_sharing_started_at FROM rooms WHERE id=$1",
        [owner.roomId],
      )
    ).rows[0].usage_sharing_started_at.getTime();
    assert.equal((await screen(host, true)).ok, true);
    assert.equal(
      (
        await testSql.query(
          "SELECT usage_sharing_started_at FROM rooms WHERE id=$1",
          [owner.roomId],
        )
      ).rows[0].usage_sharing_started_at.getTime(),
      started,
      "duplicate status does not restart an interval",
    );
    await testSql.query(
      "UPDATE rooms SET usage_sharing_started_at=clock_timestamp()-interval '1 second',usage_sharing_until=clock_timestamp()+interval '45 seconds' WHERE id=$1",
      [owner.roomId],
    );
    await screen(replacement, false);
    assert.ok(
      (
        await testSql.query(
          "SELECT usage_sharing_started_at FROM rooms WHERE id=$1",
          [owner.roomId],
        )
      ).rows[0].usage_sharing_started_at,
      "another participant cannot stop the presenter interval",
    );
    assert.equal((await screen(host, false)).ok, true);
    const shared = (await totals(a)).sharing - before.sharing;
    assert.ok(shared >= 1000 && shared < 5000);
    await screen(host, false);
    assert.equal((await totals(a)).sharing - before.sharing, shared);
    assert.equal((await host.timeout(3000).emitWithAck("room:leave")).ok, true);
    await Promise.all([a.cleanup(), b.cleanup()]);
    after = await totals(a);
    assert.equal(after.closed - before.closed, 1);
    assert.ok(after.duration >= before.duration);
    assert.equal(after.messages - before.messages, 1);
    for (const table of ["rooms", "messages", "participations"])
      assert.equal(
        (
          await testSql.query(
            `SELECT 1 FROM ${table} WHERE ${table === "rooms" ? "id" : "room_id"}=$1`,
            [owner.roomId],
          )
        ).rowCount,
        0,
      );
    const columns = (
      await testSql.query(
        "SELECT data_type FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='usage_daily'",
      )
    ).rows;
    assert.ok(
      columns.every((row) =>
        ["date", "bigint", "integer"].includes(row.data_type),
      ),
      "persistent metrics only allow a date and numbers",
    );
    const retained = JSON.stringify(
      (await testSql.query("SELECT * FROM usage_daily")).rows,
    );
    for (const secret of [
      text,
      owner.roomId,
      owner.token,
      owner.invite,
      "PRIVATE_HOST_NAME",
      "PRIVATE_ROOM_TITLE",
    ])
      assert.equal(retained.includes(secret), false);
    const report = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/usage-report.ts", "--days", "30"],
      { env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: "utf8" },
    );
    assert.equal(report.status, 0, report.stderr);
    assert.ok(Array.isArray(JSON.parse(report.stdout)));
    assert.equal(report.stdout.includes(text), false);
    const csv = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/usage-report.ts", "--format", "csv"],
      { env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: "utf8" },
    );
    assert.equal(csv.status, 0, csv.stderr);
    assert.ok(csv.stdout.startsWith("day,rooms_created,rooms_closed,"));
    assert.equal(viewer.connected, false);
  } finally {
    for (const socket of sockets) socket.disconnect();
    if (owner?.roomId)
      await testSql.query("DELETE FROM rooms WHERE id=$1", [owner.roomId]);
    await a.close();
    await b.close();
  }
});

test("concurrent late cleanups finalize usage once at logical expiry, not at cron execution time", async () => {
  const a = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    maintenanceInterval: 60000,
  });
  const b = await createBackend({
    databaseUrl: databaseUrl!,
    origin,
    maintenanceInterval: 60000,
  });
  const base = await listen(a);
  let owner: any;
  try {
    const response = await fetch(base + "/rooms", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "X-Forwarded-For": "198.51.100.172",
      },
      body: "{}",
    });
    assert.equal(response.status, 200);
    owner = await response.json();
    await testSql.query(
      "UPDATE rooms SET created_at=date_trunc('second',clock_timestamp())-interval '4 minutes' WHERE id=$1",
      [owner.roomId],
    );
    await testSql.query(
      "UPDATE participations SET expires_at=(SELECT created_at+interval '60 seconds' FROM rooms WHERE id=$2) WHERE id=$1",
      [owner.participantId, owner.roomId],
    );
    await testSql.query(
      "UPDATE rooms SET runtime=jsonb_set(runtime,'{presenterId}',to_jsonb($2::text)),usage_sharing_pid=$2::uuid,usage_sharing_started_at=created_at+interval '10 seconds',usage_sharing_until=created_at+interval '20 seconds' WHERE id=$1",
      [owner.roomId, owner.participantId],
    );
    const before = await totals(a);
    await Promise.all([a.cleanup(), b.cleanup()]);
    const after = await totals(a);
    assert.equal(after.closed - before.closed, 1);
    assert.equal(after.duration - before.duration, 60000);
    assert.equal(
      after.sharing - before.sharing,
      10000,
      "capture stops at its lease even when cleanup runs much later",
    );
    await b.cleanup();
    assert.deepEqual(await totals(a), after);
  } finally {
    if (owner?.roomId)
      await testSql.query("DELETE FROM rooms WHERE id=$1", [owner.roomId]);
    await a.close();
    await b.close();
  }
});

test("UTC sharing buckets and metric counters remain transactional", async () => {
  const backend = await createBackend({ databaseUrl: databaseUrl!, origin });
  const client = await testSql.connect();
  try {
    const before = await totals(backend);
    await client.query("BEGIN");
    await client.query("INSERT INTO rooms(id,title) VALUES($1,$2)", [
      randomUUID(),
      "rollback fixture",
    ]);
    await client.query("ROLLBACK");
    assert.deepEqual(
      await totals(backend),
      before,
      "a failed creation transaction leaves no metric",
    );
    const previous = (
      await client.query(
        "SELECT coalesce(sum(screen_share_ms),0) AS n FROM usage_daily WHERE day IN ('2001-01-01','2001-01-02')",
      )
    ).rows[0];
    await client.query("SET TIME ZONE 'America/Sao_Paulo'");
    await client.query(
      "SELECT usage_add_sharing('2001-01-01T23:59:30Z','2001-01-02T00:00:30Z')",
    );
    const rows = (
      await client.query(
        "SELECT to_char(day,'YYYY-MM-DD') AS day,screen_share_ms FROM usage_daily WHERE day IN ('2001-01-01','2001-01-02') ORDER BY day",
      )
    ).rows;
    assert.deepEqual(
      rows.map((row) => row.day),
      ["2001-01-01", "2001-01-02"],
    );
    assert.equal(
      rows.reduce((sum, row) => sum + Number(row.screen_share_ms), 0) -
        Number(previous.n),
      60000,
    );
    assert.ok(rows.every((row) => Number(row.screen_share_ms) >= 30000));
  } finally {
    await client.query("RESET TIME ZONE");
    client.release();
    await backend.close();
  }
});
