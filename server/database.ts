import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "./generated/prisma/client.js";

export { Prisma };
export type Database = PrismaClient | Prisma.TransactionClient;
export type Transaction = Prisma.TransactionClient;
export type {
  Message as StoredMessage,
  Participation as StoredParticipant,
  Room as StoredRoom,
} from "./generated/prisma/client.js";

/** Each backend/Function owns one Prisma client; Prisma owns its driver pool. */
export function createDatabase(connectionString: string) {
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  const adapter = new PrismaPg({
    connectionString,
    max: 4,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });
  return new PrismaClient({ adapter, log: [] });
}
export const json = (value: unknown) => value as Prisma.InputJsonValue;
