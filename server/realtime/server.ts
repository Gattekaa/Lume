import { databaseConnectionString } from "../connection-string.js";
import { createAdapter } from "@socket.io/postgres-adapter";
import { createServer } from "node:http";
import { REALTIME_PATH } from "../../shared/endpoints.js";
import { Pool } from "pg";
import { Server } from "socket.io";
import type { ClientEvents, ServerEvents } from "../../shared/protocol.js";
import { createDatabase } from "../database.js";
import { roomPolicy } from "../policy.js";
import { createRateLimiter } from "../rate-limit.js";
import { listenForRoomMaintenance } from "./maintenance-listener.js";
import { registerChat } from "./chat.js";
import { createRoomConnection } from "./connection.js";
import { registerMedia } from "./media.js";
import { registerModeration } from "./moderation.js";
import { registerPresentation } from "./presentation.js";
import { registerSignaling } from "./signaling.js";
import { registerWatch } from "./watch.js";
import { createRoomCleanup } from "../rooms/maintenance.js";
import { createRoomRepository } from "../rooms/repository.js";
import { after } from "../rooms/runtime.js";
import { refreshUsage } from "../usage.js";
export async function createRealtimeServer(options: {
  databaseUrl: string;
  brokerDatabaseUrl?: string;
  origin?: string;
  socketPath?: string;
  maintenanceInterval?: number;
}) {
  const broker = new Pool({
    connectionString: databaseConnectionString(
      options.brokerDatabaseUrl ?? options.databaseUrl,
    ),
    max: 2,
    connectionTimeoutMillis: 10000,
  });
  const db = createDatabase(options.databaseUrl);
  const report = (error: unknown) =>
    console.error(
      "Lume backend error",
      error instanceof Error ? error.name : "UnknownError",
    );
  broker.on("error", report);
  try {
    await db.$connect();
  } catch (error) {
    await db.$disconnect();
    await broker.end();
    throw error;
  }
  const origins = (options.origin ?? "http://localhost:3000")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const allowed = new Set(origins);
  const http = createServer((_request, response) => {
    response.writeHead(404, { "Cache-Control": "no-store" });
    response.end();
  });
  const io = new Server<ClientEvents, ServerEvents>(http, {
    path: options.socketPath ?? REALTIME_PATH,
    addTrailingSlash: false,
    transports: ["websocket"],
    serveClient: false,
    maxHttpBufferSize: 64000,
    allowRequest: (req, done) =>
      done(null, allowed.has(req.headers.origin ?? "")),
  });
  function resetSignaling() {
    for (const socket of io.sockets.sockets.values()) socket.conn.close();
  }
  broker.on("connect", (client) =>
    client.on("error", (error) => {
      report(error);
      resetSignaling();
    }),
  );
  io.adapter(
    createAdapter(broker, {
      errorHandler: (error) => {
        report(error);
        resetSignaling();
      },
    }),
  );
  let closing = false;
  let ticking = false;
  const tasks = new Set<Promise<unknown>>();
  function background(task: Promise<unknown>) {
    tasks.add(task);
    void task.catch(report).finally(() => tasks.delete(task));
  }
  async function drain() {
    while (tasks.size) await Promise.allSettled([...tasks]);
  }

  const rooms = createRoomRepository(db);
  const enforceRateLimit = createRateLimiter(db);
  const cleanup = createRoomCleanup(
    db,
    {
      publishState(snapshot) {
        io.to(snapshot.id).emit("room:state", snapshot);
      },
      removeRoom(id, reason) {
        io.to(id).emit("room:removed", reason);
        io.in(id).disconnectSockets(true);
      },
    },
    rooms,
  );
  let closeMaintenance: () => Promise<void>;
  try {
    closeMaintenance = await listenForRoomMaintenance({
      databaseUrl: options.brokerDatabaseUrl ?? options.databaseUrl,
      onFailure(error) {
        report(error);
        resetSignaling();
      },
      onRoomChanged(roomId) {
        background(
          (async () => {
            if (!io.sockets.adapter.rooms.has(roomId)) return;
            const room = await db.room.findUnique({ where: { id: roomId } });
            if (!room) {
              io.local.to(roomId).emit("room:removed", "A sessão expirou.");
              io.local.in(roomId).disconnectSockets(true);
              return;
            }
            const snapshot = await rooms.getRoomState(db, room);
            io.local.to(roomId).emit("room:state", snapshot);
          })(),
        );
      },
    });
  } catch (error) {
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await db.$disconnect();
    await broker.end();
    throw error;
  }
  io.on("connection", (socket) => {
    const connection = createRoomConnection({
      socket,
      io,
      db,
      rooms,
      background,
      enforceRateLimit,
    });
    registerChat(connection);
    registerPresentation(connection);
    registerModeration(connection);
    registerMedia(connection);
    registerSignaling(connection);
    registerWatch(connection);
  });
  const timer = setInterval(() => {
    if (closing || ticking || !io.sockets.sockets.size) return;
    ticking = true;
    background(
      (async () => {
        const socketIds = [...io.sockets.sockets.keys()];
        await db.participation.updateMany({
          where: { socketId: { in: socketIds }, removedAt: null },
          data: {
            connectedUntil: after(roomPolicy.presenceLeaseMs),
            expiresAt: after(roomPolicy.participantGraceMs),
          },
        });
        await refreshUsage(db, socketIds);
        await cleanup();
      })().finally(() => {
        ticking = false;
      }),
    );
  }, options.maintenanceInterval ?? roomPolicy.maintenanceIntervalMs);
  timer.unref();
  return {
    http,
    io,
    db,
    cleanup,
    drain,
    close: async () => {
      closing = true;
      clearInterval(timer);
      await closeMaintenance();
      await new Promise<void>((resolve) => io.close(() => resolve()));
      await drain();
      await db.$disconnect();
      await broker.end();
    },
  };
}
