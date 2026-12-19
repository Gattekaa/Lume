import type { Database, Transaction } from "./database.js";

function utcDay() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

/** Called inside the Prisma transaction holding the room lock. */
export async function recordUsageJoin(
  client: Transaction,
  roomId: string,
  participantId: string,
) {
  const first = await client.participation.updateMany({
    where: {
      id: participantId,
      roomId,
      usageCounted: false,
      room: { is: { usageEnabled: true } },
    },
    data: { usageCounted: true },
  });
  if (first.count) {
    const day = utcDay();
    await client.usageDaily.upsert({
      where: { day },
      create: { day, participantsJoined: 1 },
      update: { participantsJoined: { increment: 1 } },
    });
  }
  await recordUsagePeak(client, roomId);
}

async function recordUsagePeak(client: Database, roomId: string) {
  // Atomic aggregate/upsert; the tagged template parameterizes every value.
  await client.$executeRaw`INSERT INTO usage_daily(day,peak_room_participants)
  SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date,count(*)::integer FROM participations
  WHERE room_id=${roomId}::uuid AND removed_at IS NULL AND socket_id IS NOT NULL AND connected_until>clock_timestamp()
   AND expires_at>clock_timestamp() AND EXISTS(SELECT 1 FROM rooms WHERE id=${roomId}::uuid AND usage_enabled)
  HAVING count(*)>0
  ON CONFLICT(day) DO UPDATE SET peak_room_participants=greatest(usage_daily.peak_room_participants,EXCLUDED.peak_room_participants)`;
}

export async function setUsageSharing(
  client: Database,
  roomId: string,
  participantId: string,
  active: boolean,
) {
  // This function maintains UTC time buckets and the capture lease in PostgreSQL.
  await client.$executeRaw`SELECT usage_set_sharing(${roomId}::uuid,${participantId}::uuid,${active}::boolean)`;
}

export async function refreshUsage(client: Database, socketIds: string[]) {
  const active = await client.participation.findMany({
    where: {
      socketId: { in: socketIds },
      removedAt: null,
      connectedUntil: { gt: new Date() },
      room: { is: { usageEnabled: true } },
    },
    distinct: ["roomId"],
    select: { roomId: true, room: { select: { usageSharingPid: true } } },
  });
  for (const row of active) {
    await recordUsagePeak(client, row.roomId);
    const participantId = row.room.usageSharingPid;
    if (
      participantId &&
      (await client.participation.findFirst({
        where: {
          id: participantId,
          socketId: { in: socketIds },
          removedAt: null,
        },
        select: { id: true },
      }))
    )
      await setUsageSharing(client, row.roomId, participantId, true);
  }
}
