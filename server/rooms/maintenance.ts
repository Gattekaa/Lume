import type { createDatabase } from "../database.js";
import { roomPolicy } from "../policy.js";
import type { RoomEvents } from "./events.js";
import type { RoomRepository } from "./repository.js";
import { after, expiredRoom, runtime } from "./runtime.js";

export function createRoomCleanup(
  db: ReturnType<typeof createDatabase>,
  events: RoomEvents,
  rooms: RoomRepository,
) {
  const { transaction, lockActiveRoom, saveRuntime, getRoomState } = rooms;
  let maintenance: Promise<void> | undefined;
  async function cleanup() {
    if (maintenance) return maintenance;
    maintenance = (async () => {
      const expired = await db.room.findMany({
        where: expiredRoom(),
        select: { id: true },
      });
      for (const row of expired) {
        const deleted = await db.room.deleteMany({
          where: { id: row.id, ...expiredRoom() },
        });
        if (deleted.count) {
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
          if (
            !(await client.room.findUnique({
              where: { id },
              select: { id: true },
            }))
          )
            return;
          const row = await lockActiveRoom(client, id);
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
