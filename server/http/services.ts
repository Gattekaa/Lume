import { createDatabase } from "../database.js";
import { createRateLimiter } from "../rate-limit.js";
import { createRoomAccessService } from "../rooms/access-service.js";
import { createRoomCleanup } from "../rooms/maintenance.js";
import { createRoomRepository } from "../rooms/repository.js";
import { createMaintenancePublisher } from "./maintenance-publisher.js";

type HttpDatabase = ReturnType<typeof createDatabase>;

export type HttpServiceOptions = {
  databaseUrl: string;
  origin?: string;
  cronSecret?: string;
};

async function connectDatabase(databaseUrl: string): Promise<HttpDatabase> {
  const db = createDatabase(databaseUrl);
  try {
    await db.$connect();
    return db;
  } catch (error) {
    await db.$disconnect();
    throw error;
  }
}

function composeServices(
  db: HttpDatabase,
  origin?: string,
  cronSecret?: string,
) {
  const rooms = createRoomRepository(db);
  const publisher = createMaintenancePublisher(db);
  return {
    db,
    rooms,
    origin,
    cronSecret,
    access: createRoomAccessService(db, rooms),
    enforceRateLimit: createRateLimiter(db),
    cleanup: createRoomCleanup(db, publisher, rooms),
    close: () => db.$disconnect(),
  };
}

/** Isolated instances own their driver pool and can close it independently. */
export async function createHttpServices(options: HttpServiceOptions) {
  const db = await connectDatabase(options.databaseUrl);
  return composeServices(db, options.origin, options.cronSecret);
}

export type HttpServices = Awaited<ReturnType<typeof createHttpServices>>;
type HttpGlobal = typeof globalThis & {
  lumeHttpDatabase?: Promise<HttpDatabase>;
};

let pendingServices: Promise<HttpServices> | undefined;

/** Keep the driver pool across HMR, while rebuilding application closures. */
export function getHttpServices(): Promise<HttpServices> {
  if (pendingServices) return pendingServices;

  const shared = globalThis as HttpGlobal;
  if (!shared.lumeHttpDatabase) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error("DATABASE_URL is required.");
    const pendingDatabase = connectDatabase(databaseUrl);
    shared.lumeHttpDatabase = pendingDatabase;
    void pendingDatabase.catch(() => {
      if (shared.lumeHttpDatabase === pendingDatabase)
        delete shared.lumeHttpDatabase;
    });
  }

  const pending = shared.lumeHttpDatabase.then((db) =>
    composeServices(db, process.env.WEB_ORIGIN, process.env.CRON_SECRET),
  );
  pendingServices = pending;
  void pending.catch(() => {
    if (pendingServices === pending) pendingServices = undefined;
  });
  return pending;
}
