import type { createDatabase } from "../database.js";
import { MAINTENANCE_CHANNEL, type RoomEvents } from "../rooms/events.js";

/** Notify live instances to reload committed room state; no chat enters the notification. */
export function createMaintenancePublisher(
  db: ReturnType<typeof createDatabase>,
): RoomEvents {
  async function invalidate(roomId: string) {
    await db.$executeRaw`SELECT pg_notify(${MAINTENANCE_CHANNEL}, ${roomId})`;
  }
  return {
    publishState: (snapshot) => invalidate(snapshot.id),
    removeRoom: (roomId) => invalidate(roomId),
  };
}
