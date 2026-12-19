import { z } from "zod";
import { uuidSchema } from "../security.js";
import type { RoomConnection } from "./connection.js";
export function registerSignaling(context: RoomConnection) {
  const { io, db, requireParticipant, on } = context;
  const { enforceRateLimit } = context;
  on("rtc:signal", async (data) => {
    const { roomId, participantId } = context;
    await requireParticipant(db);
    await enforceRateLimit(`signal:${participantId}`, 120, 10000);
    const payload = z
      .object({
        to: uuidSchema,
        connectionId: uuidSchema.optional(),
        replyTo: uuidSchema.optional(),
        restart: uuidSchema.optional(),
        description: z
          .object({
            type: z.enum(["offer", "answer", "rollback", "pranswer"]),
            sdp: z.string().max(50000).optional(),
          })
          .optional(),
        candidate: z
          .object({
            candidate: z.string().max(4000).optional(),
            sdpMid: z.string().nullable().optional(),
            sdpMLineIndex: z.number().int().nullable().optional(),
            usernameFragment: z.string().nullable().optional(),
          })
          .optional(),
      })
      .parse(data);
    if (payload.to === participantId) return;
    const target = await db.participation.findFirst({
      where: {
        id: payload.to,
        roomId,
        removedAt: null,
        connectedUntil: { gt: new Date() },
      },
      select: { socketId: true },
    });
    if (target?.socketId)
      io.to(target.socketId).emit("rtc:signal", {
        from: participantId,
        connectionId: payload.connectionId,
        replyTo: payload.replyTo,
        restart: payload.restart,
        description: payload.description,
        candidate: payload.candidate,
      });
  });
}
