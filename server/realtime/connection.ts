import { z } from "zod";
import type { ClientEvents, RoomState } from "../../shared/protocol.js";
import type {
  Database,
  StoredParticipant,
  StoredRoom,
  Transaction,
  createDatabase,
} from "../database.js";
import { roomPolicy } from "../policy.js";
import type { RateLimiter } from "../rate-limit.js";
import type { RoomRepository } from "../rooms/repository.js";
import { activeRoom, after, runtime, type Runtime } from "../rooms/runtime.js";
import { capabilitySchema, fail, safeError, uuidSchema } from "../security.js";
import { recordUsageJoin, setUsageSharing } from "../usage.js";
import type { RoomServer, RoomSocket } from "./types.js";

type Dependencies = {
  socket: RoomSocket;
  io: RoomServer;
  db: ReturnType<typeof createDatabase>;
  rooms: RoomRepository;
  background: (task: Promise<unknown>) => void;
  enforceRateLimit: RateLimiter;
};

export function createRoomConnection({
  socket,
  io,
  db,
  rooms,
  background,
  enforceRateLimit,
}: Dependencies) {
  const {
    transaction,
    lockActiveRoom,
    findMemberByToken,
    getRoomState,
    saveRuntime,
  } = rooms;
  const publish = (snapshot: RoomState) =>
    io.to(snapshot.id).emit("room:state", snapshot);
  const removeSocket = (sessionId: string, reason: string) => {
    io.to(sessionId).emit("room:removed", reason);
    io.in(sessionId).disconnectSockets(true);
  };
  async function closeRoom(
    id: string,
    reason: string,
    beforeDisconnect?: () => void,
  ) {
    const deleted = await db.room.deleteMany({ where: { id } });
    if (!deleted.count) return;
    beforeDisconnect?.();
    io.to(id).emit("room:removed", reason);
    io.in(id).disconnectSockets(true);
  }
  let roomId = "";
  let participantId = "";
  let joining = false;
  const ok = (ack: unknown, data: unknown = {}) => {
    if (typeof ack === "function") ack({ ok: true, data });
  };
  async function requireParticipant(
    client: Database,
    options: { permission: "member" | "owner" } = { permission: "member" },
  ) {
    if (!roomId || !participantId) fail("Você não está conectado à sala.");
    const participant = await client.participation.findFirst({
      where: {
        id: participantId,
        roomId,
        socketId: socket.id,
        removedAt: null,
        expiresAt: { gt: new Date() },
        connectedUntil: { gt: new Date() },
        room: { is: activeRoom() },
      },
    });
    if (!participant) fail("Você não está conectado à sala.");
    if (options.permission === "owner" && participant.role !== "owner")
      fail("Somente o proprietário pode fazer isso.");
    return participant;
  }
  type Permission = "member" | "owner";
  type MutationContext = {
    transaction: Transaction;
    room: StoredRoom;
    runtime: Runtime;
    participant: StoredParticipant;
  };

  async function mutateRoom<Result>(
    options: { permission: Permission; broadcast?: boolean },
    mutate: (context: MutationContext) => Result | Promise<Result>,
  ) {
    const result = await transaction(async (transaction) => {
      if (!roomId) fail("Você não está conectado à sala.");
      const room = await lockActiveRoom(transaction, roomId);
      const participant = await requireParticipant(transaction, {
        permission: options.permission,
      });
      const roomRuntime = runtime(room);
      const value = await mutate({
        transaction,
        room,
        runtime: roomRuntime,
        participant,
      });
      const updatedRoom = await saveRuntime(transaction, room, roomRuntime);
      const snapshot =
        options.broadcast === false
          ? undefined
          : await getRoomState(transaction, updatedRoom);
      return { value, snapshot };
    });
    if (result.snapshot) publish(result.snapshot);
    return result.value;
  }
  function on<Event extends keyof ClientEvents>(
    event: Event,
    handler: (...args: Parameters<ClientEvents[Event]>) => unknown,
  ) {
    const listener = (...args: Parameters<ClientEvents[Event]>) => {
      const task = enforceRateLimit(`socket:${socket.id}`, 600)
        .then(() => handler(...args))
        .catch((error: unknown) => {
          if (event === "room:join") joining = false;
          const ack: unknown = args.at(-1);
          if (typeof ack === "function")
            ack({ ok: false, error: safeError(error) });
        });
      background(task);
    };
    // Socket.IO's reserved-event conditional cannot resolve a generic event key.
    // The public registrar still checks every handler against ClientEvents.
    socket.on(event, listener as never);
  }
  on("room:join", async (data, ack) => {
    if (roomId || joining) fail("Esta conexão já entrou em uma sala.");
    joining = true;
    const payload = z
      .object({ roomId: uuidSchema, token: capabilitySchema })
      .parse(data);
    const result = await transaction(async (client) => {
      const row = await lockActiveRoom(client, payload.roomId);
      const member = await findMemberByToken(
        client,
        payload.roomId,
        payload.token,
      );
      const previous = member.socketId;
      await client.participation.update({
        where: { id: member.id },
        data: {
          socketId: socket.id,
          connectedUntil: after(roomPolicy.presenceLeaseMs),
          expiresAt: after(roomPolicy.participantGraceMs),
          mic: false,
          speaking: false,
        },
      });
      await recordUsageJoin(client, payload.roomId, member.id);
      const updatedRoom = await saveRuntime(client, row, runtime(row));
      return {
        snapshot: await getRoomState(client, updatedRoom),
        previous,
        participantId: member.id,
      };
    });
    roomId = payload.roomId;
    participantId = result.participantId;
    joining = false;
    if (!socket.connected) {
      await disconnected();
      return;
    }
    await socket.join([roomId, `participant:${participantId}`]);
    if (result.previous && result.previous !== socket.id)
      removeSocket(result.previous, "Sua sessão foi aberta em outra aba.");
    publish(result.snapshot);
    ok(ack, result.snapshot);
  });
  on("room:leave", async (ack) => {
    const participant = await requireParticipant(db);
    if (participant.role === "owner")
      await closeRoom(roomId, "O proprietário saiu e encerrou a sala.", () =>
        ok(ack),
      );
    else {
      await mutateRoom(
        { permission: "member" },
        async ({ transaction, runtime }) => {
          await transaction.participation.update({
            where: { id: participantId },
            data: {
              removedAt: new Date(),
              socketId: null,
              connectedUntil: null,
            },
          });
          runtime.requests = runtime.requests.filter(
            (id) => id !== participantId,
          );
          if (runtime.presenterId === participantId) runtime.presenterId = null;
        },
      );
      ok(ack);
      socket.disconnect(true);
    }
  });
  async function disconnected() {
    if (!roomId || !participantId) return;
    const snapshot = await transaction(async (client) => {
      if (
        !(await client.room.findUnique({
          where: { id: roomId },
          select: { id: true },
        }))
      )
        return;
      const row = await lockActiveRoom(client, roomId);
      const data = runtime(row);
      const result = await client.participation.updateMany({
        where: { id: participantId, socketId: socket.id, removedAt: null },
        data: {
          socketId: null,
          connectedUntil: null,
          mic: false,
          speaking: false,
          expiresAt: after(roomPolicy.participantGraceMs),
        },
      });
      if (!result.count) return;
      await setUsageSharing(client, roomId, participantId, false);
      const updatedRoom = await saveRuntime(client, row, data);
      return getRoomState(client, updatedRoom);
    });
    if (snapshot) publish(snapshot);
  }
  socket.on("disconnect", () => background(disconnected()));

  return {
    socket,
    io,
    db,
    rooms,
    enforceRateLimit,
    requireParticipant,
    mutateRoom,
    on,
    ok,
    closeRoom,
    get roomId() {
      return roomId;
    },
    get participantId() {
      return participantId;
    },
  };
}
export type RoomConnection = ReturnType<typeof createRoomConnection>;
