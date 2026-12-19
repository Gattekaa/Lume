import { randomUUID } from "node:crypto";
import type { CreateResult, JoinResult } from "../../shared/protocol.js";
import { json, type createDatabase } from "../database.js";
import { roomPolicy } from "../policy.js";
import { createCapabilityToken, hashCapability } from "../security.js";
import type { RoomRepository } from "./repository.js";
import { after, emptyWatch } from "./runtime.js";

type CreateRoomInput = { title: string; name: string };
export function createRoomAccessService(
  db: ReturnType<typeof createDatabase>,
  rooms: RoomRepository,
) {
  const { transaction, lockActiveRoom, findInvitation, findMemberByToken } =
    rooms;
  async function createRoom(data: CreateRoomInput): Promise<CreateResult> {
    const id = randomUUID();
    const participantId = randomUUID();
    const sessionId = randomUUID();
    const participantToken = createCapabilityToken();
    const invite = createCapabilityToken();
    await transaction(async (client) => {
      await client.room.create({
        data: {
          id,
          title: data.title,
          runtime: json({
            presenterId: null,
            requests: [],
            watch: emptyWatch(),
            seen: [],
          }),
        },
      });
      await client.session.create({ data: { id: sessionId, roomId: id } });
      await client.participation.create({
        data: {
          id: participantId,
          roomId: id,
          sessionId: sessionId,
          name: data.name,
          role: "owner",
          tokenHash: hashCapability(participantToken),
          expiresAt: after(roomPolicy.participantGraceMs),
        },
      });
      await client.invite.create({
        data: {
          tokenHash: hashCapability(invite),
          roomId: id,
          expiresAt: after(roomPolicy.lifetimeMs),
        },
      });
    });
    return {
      roomId: id,
      participantId,
      token: participantToken,
      role: "owner",
      invite,
    };
  }
  async function joinRoom(
    invite: string,
    displayName?: string,
  ): Promise<JoinResult> {
    const room = await findInvitation(invite);
    const participantId = randomUUID();
    const participantToken = createCapabilityToken();
    await transaction(async (client) => {
      await lockActiveRoom(client, room.id);
      await findInvitation(invite, client);
      const total = await client.participation.count({
        where: { roomId: room.id },
      });
      const session = await client.session.findFirstOrThrow({
        where: { roomId: room.id, endedAt: null },
        select: { id: true },
      });
      await client.participation.create({
        data: {
          id: participantId,
          roomId: room.id,
          sessionId: session.id,
          name: displayName ?? `Convidado ${total}`,
          role: "guest",
          tokenHash: hashCapability(participantToken),
          expiresAt: after(roomPolicy.participantGraceMs),
        },
      });
    });
    return {
      roomId: room.id,
      participantId,
      token: participantToken,
      role: "guest",
    };
  }
  async function resumeRoom(
    roomId: string,
    participantToken: string,
  ): Promise<JoinResult> {
    const participant = await findMemberByToken(db, roomId, participantToken);
    return {
      roomId: participant.roomId,
      participantId: participant.id,
      token: participantToken,
      role: participant.role,
    };
  }
  return { createRoom, joinRoom, resumeRoom, findInvitation };
}
