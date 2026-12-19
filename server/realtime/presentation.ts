import { fail, uuidSchema } from "../security.js";
import type { RoomConnection } from "./connection.js";
export function registerPresentation(context: RoomConnection) {
  const { mutateRoom, on, ok } = context;

  on("present:request", async (ack) => {
    const { participantId } = context;
    await mutateRoom({ permission: "member" }, ({ runtime }) => {
      if (!runtime.requests.includes(participantId))
        runtime.requests.push(participantId);
    });
    ok(ack);
  });
  on("present:grant", async (data, ack) => {
    const { roomId, participantId } = context;
    const id = uuidSchema.parse(data?.participantId);
    await mutateRoom(
      { permission: "owner" },
      async ({ transaction, runtime }) => {
        if (runtime.presenterId && runtime.presenterId !== id)
          fail("Encerre a apresentação atual primeiro.");
        if (id !== participantId && !runtime.requests.includes(id))
          fail("O participante precisa solicitar apresentação.");
        if (
          !(await transaction.participation.findFirst({
            where: {
              id,
              roomId,
              socketId: { not: null },
              connectedUntil: { gt: new Date() },
              removedAt: null,
            },
            select: { id: true },
          }))
        )
          fail("Participante indisponível.");
        runtime.presenterId = id;
        runtime.requests = runtime.requests.filter((v) => v !== id);
      },
    );
    ok(ack);
  });
  on("present:stop", async (ack) => {
    const { participantId } = context;
    await mutateRoom({ permission: "member" }, ({ runtime, participant }) => {
      if (runtime.presenterId !== participantId && participant.role !== "owner")
        fail("Sem permissão.");
      runtime.presenterId = null;
    });
    ok(ack);
  });
}
