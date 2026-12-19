import { roomPolicy } from "../policy.js";
import { after } from "../rooms/runtime.js";
import {
  createCapabilityToken,
  fail,
  hashCapability,
  uuidSchema,
} from "../security.js";
import type { RoomConnection } from "./connection.js";
export function registerModeration(context: RoomConnection) {
  const { io, db, requireParticipant, mutateRoom, on, ok, closeRoom } = context;

  on("member:remove", async (data, ack) => {
    const { roomId, participantId } = context;
    const id = uuidSchema.parse(data?.participantId);
    if (id === participantId)
      fail("Encerre a sala para sair como proprietário.");
    const removed = await mutateRoom(
      { permission: "owner" },
      async ({ transaction, runtime }) => {
        const result = await transaction.participation.updateMany({
          where: { id, roomId },
          data: { removedAt: new Date(), socketId: null, connectedUntil: null },
        });
        runtime.requests = runtime.requests.filter((v) => v !== id);
        if (runtime.presenterId === id) runtime.presenterId = null;
        return result.count > 0;
      },
    );
    if (removed) {
      io.to(`participant:${id}`).emit(
        "room:removed",
        "Você foi removido da sala.",
      );
      io.in(`participant:${id}`).disconnectSockets(true);
    }
    ok(ack);
  });
  on("room:close", async (ack) => {
    const { roomId } = context;
    await requireParticipant(db, { permission: "owner" });
    await closeRoom(roomId, "O proprietário encerrou a sala.", () => ok(ack));
  });
  on("invite:rotate", async (ack) => {
    const { roomId } = context;
    const invite = createCapabilityToken();
    await mutateRoom(
      { permission: "owner", broadcast: false },
      async ({ transaction }) => {
        await transaction.invite.updateMany({
          where: { roomId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await transaction.invite.create({
          data: {
            tokenHash: hashCapability(invite),
            roomId,
            expiresAt: after(roomPolicy.lifetimeMs),
          },
        });
      },
    );
    ok(ack, { invite });
  });
}
