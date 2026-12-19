import type { RoomState } from "../../shared/protocol.js";
import type { createDatabase } from "../database.js";
import {
  json,
  type Database,
  type StoredRoom,
  type Transaction,
} from "../database.js";
import { roomPolicy } from "../policy.js";
import { databasePolicy } from "../database-policy.js";
import {
  capabilitySchema,
  fail,
  hashCapability,
  uuidSchema,
} from "../security.js";
import { activeRoom, messageDto, runtime, type Runtime } from "./runtime.js";

export function createRoomRepository(db: ReturnType<typeof createDatabase>) {
  const transaction = <T>(operation: (client: Transaction) => Promise<T>) =>
    db.$transaction(
      async (client) => {
        // Server-side limits still run if the JavaScript process is suspended.
        // Transaction-local settings are safe with transaction-mode poolers.
        await client.$queryRaw`
          SELECT set_config('lock_timeout', ${String(databasePolicy.lockTimeoutMs)}, true),
                 set_config('statement_timeout', ${String(databasePolicy.statementTimeoutMs)}, true),
                 set_config(
                   'idle_in_transaction_session_timeout',
                   ${String(databasePolicy.idleTransactionTimeoutMs)}, true
                 )
        `;
        return operation(client);
      },
      {
        maxWait: databasePolicy.transactionWaitMs,
        timeout: databasePolicy.transactionTimeoutMs,
      },
    );

  async function lockActiveRoom(client: Transaction, id: string) {
    const rows = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM rooms
      WHERE id = ${id}::uuid
        AND closed_at IS NULL
        AND created_at > now() - ${roomPolicy.lifetimeMs}::integer * interval '1 millisecond'
      FOR UPDATE
    `;
    if (!rows.length) fail("A sala foi encerrada ou expirou.");
    return (
      (await client.room.findUnique({ where: { id } })) ??
      fail("A sala foi encerrada ou expirou.")
    );
  }
  async function findMemberByToken(
    client: Database,
    id: string,
    participantToken: string,
  ) {
    uuidSchema.parse(id);
    capabilitySchema.parse(participantToken);
    return (
      (await client.participation.findFirst({
        where: {
          roomId: id,
          tokenHash: hashCapability(participantToken),
          removedAt: null,
          expiresAt: { gt: new Date() },
          room: { is: activeRoom() },
        },
      })) ?? fail("Seu acesso expirou ou a sala foi encerrada.")
    );
  }
  async function getRoomState(
    client: Database,
    row: StoredRoom,
  ): Promise<RoomState> {
    const now = new Date();
    const participants = await client.participation.findMany({
      where: { roomId: row.id, removedAt: null, expiresAt: { gt: now } },
      orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
    });
    const messages = await client.message.findMany({
      where: { roomId: row.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: roomPolicy.chatHistoryLimit,
    });
    const online = new Set(
      participants
        .filter(
          (participant) =>
            participant.socketId &&
            participant.connectedUntil &&
            participant.connectedUntil > now,
        )
        .map((participant) => participant.id),
    );
    const owner = participants.find(
      (participant) => participant.role === "owner",
    );
    const data = runtime(row);
    return {
      id: row.id,
      title: row.title,
      revision: row.revision,
      closed: false,
      participants: participants.map((participant) => ({
        id: participant.id,
        name: participant.name,
        role: participant.role,
        online: online.has(participant.id),
        mic: online.has(participant.id) && participant.mic,
        speaking:
          online.has(participant.id) && participant.mic && participant.speaking,
      })),
      messages: messages.reverse().map(messageDto),
      presenterId:
        data.presenterId &&
        participants.some((participant) => participant.id === data.presenterId)
          ? data.presenterId
          : null,
      requests: data.requests.filter((id) => online.has(id)),
      watch: data.watch,
      ownerAwayUntil:
        owner && !online.has(owner.id) ? owner.expiresAt.getTime() : null,
    };
  }
  async function saveRuntime(
    client: Transaction,
    row: StoredRoom,
    data: Runtime,
  ) {
    return client.room.update({
      where: { id: row.id },
      data: { runtime: json(data), revision: { increment: 1 } },
    });
  }
  async function findInvitation(invite: string, client: Database = db) {
    capabilitySchema.parse(invite);
    const result = await client.invite.findFirst({
      where: {
        tokenHash: hashCapability(invite),
        revokedAt: null,
        expiresAt: { gt: new Date() },
        room: {
          is: {
            ...activeRoom(),
            participations: {
              some: {
                role: "owner",
                removedAt: null,
                expiresAt: { gt: new Date() },
              },
            },
          },
        },
      },
      select: { room: { select: { id: true, title: true } } },
    });
    return (
      result?.room ?? fail("Convite expirado, revogado ou sala encerrada.")
    );
  }

  return {
    transaction,
    lockActiveRoom,
    findMemberByToken,
    getRoomState,
    saveRuntime,
    findInvitation,
  };
}
export type RoomRepository = ReturnType<typeof createRoomRepository>;
