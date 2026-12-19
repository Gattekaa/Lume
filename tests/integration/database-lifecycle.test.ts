import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { testSql } from "./test-database";
import { createDatabase } from "../../server/database";
import { databasePolicy } from "../../server/database-policy";
import { createRoomRepository } from "../../server/rooms/repository";
import { createRoomAccessService } from "../../server/rooms/access-service";
import { createRoomCleanup } from "../../server/rooms/maintenance";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "TEST_DATABASE_URL must point to a disposable database.");

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function fixture() {
  const db = createDatabase(databaseUrl!);
  await db.$connect();
  const rooms = createRoomRepository(db);
  const access = createRoomAccessService(db, rooms);
  const owner = await access.createRoom({ title: "Fixture", name: "Owner" });
  return { db, rooms, access, owner };
}

test("room lock contention fails within a server-side deadline and the pool remains usable", async () => {
  const { db, rooms, owner } = await fixture();
  const blocker = await testSql.connect();
  try {
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM rooms WHERE id=$1 FOR UPDATE", [owner.roomId]);
    const started = performance.now();
    await assert.rejects(
      rooms.transaction((client) => rooms.lockActiveRoom(client, owner.roomId)),
    );
    assert.ok(performance.now() - started < databasePolicy.lockTimeoutMs + 3000);
    await blocker.query("ROLLBACK");
    await rooms.transaction((client) => rooms.lockActiveRoom(client, owner.roomId));
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
    await db.room.deleteMany({ where: { id: owner.roomId } });
    await db.$disconnect();
  }
});

test("PostgreSQL releases a parked transaction's lock before its JavaScript resumes", async () => {
  const { db, rooms, owner } = await fixture();
  const observer = await testSql.connect();
  const locked = deferred();
  const resume = deferred();
  const operation = rooms.transaction(async (client) => {
    await rooms.lockActiveRoom(client, owner.roomId);
    locked.resolve();
    await resume.promise;
    await client.room.findUnique({ where: { id: owner.roomId } });
  });
  const outcome = operation.then(() => null, (error: unknown) => error);
  try {
    await locked.promise;
    await observer.query("BEGIN");
    await observer.query("SELECT set_config('statement_timeout', $1, true)", [
      String(databasePolicy.idleTransactionTimeoutMs + 3000),
    ]);
    const started = performance.now();
    await observer.query("SELECT id FROM rooms WHERE id=$1 FOR UPDATE", [owner.roomId]);
    assert.ok(performance.now() - started < databasePolicy.idleTransactionTimeoutMs + 2500);
    await observer.query("ROLLBACK");
    resume.resolve();
    assert.ok(await outcome, "the abandoned transaction must fail");
    await rooms.transaction((client) => rooms.lockActiveRoom(client, owner.roomId));
  } finally {
    resume.resolve();
    await observer.query("ROLLBACK");
    observer.release();
    await outcome;
    await db.room.deleteMany({ where: { id: owner.roomId } });
    await db.$disconnect();
  }
});

test("maintenance skips a locked expired room and continues cleaning unrelated rooms", async () => {
  const { db, rooms, access, owner } = await fixture();
  const other = await access.createRoom({ title: "Other", name: "Owner" });
  const blocker = await testSql.connect();
  const cleanup = createRoomCleanup(db, { publishState() {}, removeRoom() {} }, rooms);
  let cleaning: Promise<void> | undefined;
  try {
    await db.participation.updateMany({
      where: { roomId: { in: [owner.roomId, other.roomId] } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM rooms WHERE id=$1 FOR UPDATE", [owner.roomId]);
    cleaning = cleanup();
    await Promise.race([
      cleaning,
      delay(1500).then(() => {
        throw new Error("cleanup waited on a locked room");
      }),
    ]);
    assert.ok(await db.room.findUnique({ where: { id: owner.roomId } }));
    assert.equal(await db.room.findUnique({ where: { id: other.roomId } }), null);
    await blocker.query("ROLLBACK");
    await cleanup();
    assert.equal(await db.room.findUnique({ where: { id: owner.roomId } }), null);
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
    await cleaning;
    await db.room.deleteMany({ where: { id: { in: [owner.roomId, other.roomId] } } });
    await db.$disconnect();
  }
});
