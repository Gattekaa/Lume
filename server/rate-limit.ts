import type { createDatabase, Database } from "./database.js";
import { PublicError, hashCapability } from "./security.js";

export class RateLimitError extends PublicError {
  constructor() {
    super("Muitas tentativas. Aguarde um momento.");
  }
}

export function createRateLimiter(db: ReturnType<typeof createDatabase>) {
  async function enforceRateLimit(
    key: string,
    max: number,
    windowMs = 60000,
    client: Database = db,
  ) {
    const keyHash = hashCapability(key);
    // Atomic window rollover/increment; values are bound by Prisma's tagged SQL.
    const rows = await client.$queryRaw<{ count: number }[]>`
      INSERT INTO rate_limits (key, count, expires_at)
      VALUES (${keyHash}, 1, now() + ${windowMs}::integer * interval '1 millisecond')
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN rate_limits.expires_at <= now() THEN 1
          ELSE rate_limits.count + 1
        END,
        expires_at = CASE
          WHEN rate_limits.expires_at <= now() THEN EXCLUDED.expires_at
          ELSE rate_limits.expires_at
        END
      RETURNING count
    `;
    if (rows[0].count > max) throw new RateLimitError();
  }
  return enforceRateLimit;
}
export type RateLimiter = ReturnType<typeof createRateLimiter>;
