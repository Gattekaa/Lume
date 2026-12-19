import type { WatchState } from "../../shared/protocol.js";
import type { StoredMessage, StoredRoom } from "../database.js";
import { roomPolicy } from "../policy.js";
export const after = (ms: number) => new Date(Date.now() + ms);
export const activeRoom = () => ({
  closedAt: null,
  createdAt: { gt: after(-roomPolicy.lifetimeMs) },
});
export const expiredRoom = () => ({
  OR: [
    { createdAt: { lte: after(-roomPolicy.lifetimeMs) } },
    {
      participations: {
        none: {
          role: "owner" as const,
          removedAt: null,
          expiresAt: { gt: new Date() },
        },
      },
    },
  ],
});
export const emptyWatch = (): WatchState => ({
  seq: 0,
  content: "",
  position: 0,
  playing: false,
  buffering: false,
  updatedAt: Date.now(),
});
export type Runtime = {
  presenterId: string | null;
  requests: string[];
  watch: WatchState;
  seen: string[];
};
export function runtime(row: StoredRoom): Runtime {
  return {
    presenterId: null,
    requests: [],
    watch: emptyWatch(),
    seen: [],
    ...(row.runtime as Partial<Runtime>),
  };
}
export function messageDto(message: StoredMessage) {
  return {
    id: message.id,
    clientId: message.clientId,
    participantId: message.participantId,
    name: message.name,
    text: message.text,
    at: message.createdAt.getTime(),
  };
}
