import type { RoomState } from "../../shared/protocol.js";

export const MAINTENANCE_CHANNEL = "lume_maintenance";

/** Maintenance publishes after committing database changes. */
export interface RoomEvents {
  publishState(snapshot: RoomState): void | Promise<void>;
  removeRoom(roomId: string, reason: string): void | Promise<void>;
}
