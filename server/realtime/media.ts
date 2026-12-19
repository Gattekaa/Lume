import { z } from "zod";
import { runtime } from "../rooms/runtime.js";
import { fail } from "../security.js";
import { setUsageSharing } from "../usage.js";
import type { RoomConnection } from "./connection.js";
export function registerMedia(context: RoomConnection) {
  const { requireParticipant, mutateRoom, on, ok } = context;
  const { transaction, lockActiveRoom } = context.rooms;
  on("screen:status", async (data, ack) => {
    const { roomId, participantId } = context;
    const payload = z.object({ active: z.boolean() }).strict().parse(data);
    if (!roomId) fail("Você não está conectado à sala.");
    await transaction(async (client) => {
      const row = await lockActiveRoom(client, roomId);
      await requireParticipant(client);
      if (payload.active && runtime(row).presenterId !== participantId)
        fail("Sem permissão para apresentar.");
      await setUsageSharing(client, roomId, participantId, payload.active);
    });
    ok(ack);
  });
  on("media:status", async (data) => {
    const { participantId } = context;
    const payload = z
      .object({ mic: z.boolean(), speaking: z.boolean() })
      .parse(data);
    await mutateRoom({ permission: "member" }, ({ transaction }) =>
      transaction.participation.update({
        where: { id: participantId },
        data: { mic: payload.mic, speaking: payload.mic && payload.speaking },
      }),
    );
  });
}
