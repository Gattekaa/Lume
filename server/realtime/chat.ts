import { randomUUID } from "node:crypto";
import { z } from "zod";
import { roomPolicy } from "../policy.js";
import { messageDto } from "../rooms/runtime.js";
import type { RoomConnection } from "./connection.js";
export function registerChat(context: RoomConnection) {
  const { io, mutateRoom, on, ok } = context;
  const { enforceRateLimit } = context;
  on("chat:send", async (data, ack) => {
    const { roomId, participantId } = context;
    const payload = z
      .object({
        clientId: z.string().min(1).max(80),
        text: z.string().trim().min(1).max(2000),
      })
      .parse(data);
    const result = await mutateRoom(
      { permission: "member", broadcast: false },
      async ({ transaction, participant }) => {
        const existing = await transaction.message.findUnique({
          where: {
            participantId_clientId: {
              participantId: participantId,
              clientId: payload.clientId,
            },
          },
        });
        if (existing) return { message: messageDto(existing), created: false };
        await enforceRateLimit(`chat:${participantId}`, 8, 10000, transaction);
        const inserted = await transaction.message.create({
          data: {
            id: randomUUID(),
            roomId,
            participantId: participantId,
            clientId: payload.clientId,
            name: participant.name,
            text: payload.text,
          },
        });
        const keep = await transaction.message.findMany({
          where: { roomId },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: roomPolicy.chatHistoryLimit,
          select: { id: true },
        });
        await transaction.message.deleteMany({
          where: { roomId, id: { notIn: keep.map((message) => message.id) } },
        });
        return { message: messageDto(inserted), created: true };
      },
    );
    if (result.created) io.to(roomId).emit("chat:message", result.message);
    ok(ack, result.message);
  });
}
