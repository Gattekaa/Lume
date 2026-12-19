import { z } from "zod";
import { roomPolicy } from "../policy.js";

import type { RoomConnection } from "./connection.js";
export function registerWatch(context: RoomConnection) {
  const { io, mutateRoom, on, ok } = context;
  const { enforceRateLimit } = context;
  on("watch:update", async (data, ack) => {
    const { roomId, participantId } = context;
    const payload = z
      .object({
        clientId: z.string().min(1).max(80),
        content: z.string().min(1).max(300),
        position: z.number().finite().min(0).max(864000),
        playing: z.boolean(),
        buffering: z.boolean(),
      })
      .parse(data);
    const result = await mutateRoom(
      { permission: "owner", broadcast: false },
      async ({ transaction, runtime }) => {
        if (runtime.seen.includes(payload.clientId))
          return { watch: runtime.watch, changed: false };
        await enforceRateLimit(
          `watch:${participantId}`,
          30,
          10000,
          transaction,
        );
        runtime.seen = [...runtime.seen, payload.clientId].slice(
          -roomPolicy.watchCommandHistoryLimit,
        );
        runtime.watch = {
          seq: runtime.watch.seq + 1,
          content: payload.content,
          position: payload.position,
          playing: payload.playing,
          buffering: payload.buffering,
          updatedAt: Date.now(),
        };
        return { watch: runtime.watch, changed: true };
      },
    );
    if (result.changed) io.to(roomId).emit("watch:state", result.watch);
    ok(ack, result.watch);
  });
  on("clock:ping", (clientAt, ack) => {
    if (typeof ack === "function")
      ack({
        serverAt: Date.now(),
        clientAt: typeof clientAt === "number" ? clientAt : 0,
      });
  });
}
