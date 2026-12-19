import { after } from "node:test";
import { Pool } from "pg";
if (!process.env.TEST_DATABASE_URL)
  throw new Error("TEST_DATABASE_URL is required.");
export const testSql = new Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: 2,
});
after(() => testSql.end());
