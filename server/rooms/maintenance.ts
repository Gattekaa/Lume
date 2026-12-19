import type { createDatabase } from "../database.js";
import type { Transaction } from "../database.js";
import { roomPolicy } from "../policy.js";
import type { RoomEvents } from "./events.js";
import type { RoomRepository } from "./repository.js";
import { activeRoom, after, expiredRoom, runtime } from "./runtime.js";

async function lockForMaintenance(client: Transaction, id: string) {
  const rows = await client.$queryRaw<{ id: string }[]>`
    SELECT id FROM rooms WHERE id = ${id}::uuid FOR UPDATE SKIP LOCKED
  `;
  return rows.length > 0;
}

export function createRoomCleanup(
  db: ReturnType<typeof createDatabase>,
  events: RoomEvents,
  rooms: RoomRepository,
) {
  const { transaction, saveRuntime, getRoomState } = rooms;
  let maintenance: Promise<void> | undefined;
  async function cleanup() {
    if (maintenance) return maintenance;
    maintenance = (async () => {
      const expired = await db.room.findMany({
        where: expiredRoom(),
        select: { id: true },
      });
      for (const row of expired) {
        const deleted = await transaction(async (client) => {
          if (!(await lockForMaintenance(client, row.id))) return false;
          const result = await client.room.deleteMany({
            where: { id: row.id, ...expiredRoom() },
          });
          return result.count > 0;
        });
        if (deleted) {
          await events.removeRoom(row.id, "A sessão expirou.");
        }
      }
      const stale = await db.participation.findMany({
        where: { socketId: { not: null }, connectedUntil: { lte: new Date() } },
        distinct: ["roomId"],
        select: { roomId: true },
      });
      for (const { roomId: id } of stale) {
        const snapshot = await transaction(async (client) => {
          if (!(await lockForMaintenance(client, id))) return;
          const row = await client.room.findFirst({
            where: { id, ...activeRoom() },
          });
          if (!row) return;
          const data = runtime(row);
          const lost = await client.participation.updateManyAndReturn({
            where: { roomId: id, connectedUntil: { lte: new Date() } },
            data: {
              socketId: null,
              connectedUntil: null,
              mic: false,
              speaking: false,
            },
            select: { id: true },
          });
          if (!lost.length) return;
          const ids = new Set(lost.map((participant) => participant.id));
          if (data.presenterId && ids.has(data.presenterId))
            data.presenterId = null;
          data.requests = data.requests.filter(
            (participantId) => !ids.has(participantId),
          );
          const updatedRoom = await saveRuntime(client, row, data);
          return getRoomState(client, updatedRoom);
        });
        if (snapshot) await events.publishState(snapshot);
      }
      await db.rateLimit.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
      await db.socketIoAttachment.deleteMany({
        where: {
          createdAt: { lt: after(-roomPolicy.adapterAttachmentLifetimeMs) },
        },
      });
    })().finally(() => {
      maintenance = undefined;
    });
    return maintenance;
  }

  return cleanup;
}
