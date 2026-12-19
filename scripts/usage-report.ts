import { createDatabase, Prisma } from "../server/database";

async function main() {
  const args = process.argv.slice(2);
  let days = 30,
    format = "json";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--days") days = Number(args[++i]);
    else if (args[i] === "--format") format = args[++i];
    else throw new Error("Use: --days 30 --format json|csv");
  }
  if (
    !Number.isInteger(days) ||
    days < 1 ||
    days > 3660 ||
    !["json", "csv"].includes(format)
  )
    throw new Error("Use --days entre 1 e 3660 e --format json|csv.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL para consultar as métricas.");
  const db = createDatabase(url),
    now = new Date(),
    today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  try {
    const data = await db.usageDaily.findMany({
      where: {
        day: {
          gte: new Date(today - (days - 1) * 86400000),
          lt: new Date(today + 86400000),
        },
      },
      orderBy: { day: "asc" },
    });
    const seconds = (ms: bigint) => new Prisma.Decimal(ms.toString()).div(1000);
    const rows = data.map((row) => ({
      day: row.day.toISOString().slice(0, 10),
      rooms_created: row.roomsCreated.toString(),
      rooms_closed: row.roomsClosed.toString(),
      participants_joined: row.participantsJoined.toString(),
      peak_room_participants: row.peakRoomParticipants,
      messages_sent: row.messagesSent.toString(),
      total_room_duration_seconds: seconds(row.closedRoomDurationMs).toFixed(3),
      average_room_duration_seconds:
        row.roomsClosed === 0n
          ? null
          : seconds(row.closedRoomDurationMs)
              .div(row.roomsClosed.toString())
              .toFixed(3),
      screen_share_seconds: seconds(row.screenShareMs).toFixed(3),
    }));
    if (format === "json") console.log(JSON.stringify(rows, null, 2));
    else {
      const columns = [
        "day",
        "rooms_created",
        "rooms_closed",
        "participants_joined",
        "peak_room_participants",
        "messages_sent",
        "total_room_duration_seconds",
        "average_room_duration_seconds",
        "screen_share_seconds",
      ] as const;
      const cell = (value: unknown) =>
        value == null ? "" : '"' + String(value).replaceAll('"', '""') + '"';
      console.log(
        [
          columns.join(","),
          ...rows.map((row) => columns.map((key) => cell(row[key])).join(",")),
        ].join("\n"),
      );
    }
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => {
  console.error(
    error instanceof Error && error.name === "Error"
      ? error.message
      : "Não foi possível consultar as métricas. Confira o banco e as migrações.",
  );
  process.exitCode = 1;
});
