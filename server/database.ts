import { databaseConnectionString } from "./connection-string.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { Prisma, PrismaClient } from "./generated/prisma/client.js";

export { Prisma };
export type Database = PrismaClient | Prisma.TransactionClient;
export type Transaction = Prisma.TransactionClient;
export type {
  Message as StoredMessage,
  Participation as StoredParticipant,
  Room as StoredRoom,
} from "./generated/prisma/client.js";

/** Prisma owns the pool lifetime; idle clients are released before suspension. */
export function createDatabase(connectionString: string) {
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  const pool = new Pool({
    connectionString: databaseConnectionString(connectionString),
    max: 4,
    idleTimeoutMillis: 1000,
    connectionTimeoutMillis: 10000,
  });
  if (process.env.VERCEL === "1") attachDatabasePool(pool);
  const adapter = new PrismaPg(pool, { disposeExternalPool: true });
  return new PrismaClient({ adapter, log: [] });
}
export const json = (value: unknown) => value as Prisma.InputJsonValue;
