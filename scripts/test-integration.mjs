import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
if (!process.env.TEST_DATABASE_URL) {
  console.error(
    "Defina TEST_DATABASE_URL com um banco descartável para executar os testes de integração.",
  );
  process.exit(1);
}
const env = {
  ...process.env,
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  DATABASE_DIRECT_URL: process.env.TEST_DATABASE_URL,
};
const migrations = spawnSync(
  process.execPath,
  [
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
    "--config",
    "prisma7.config.ts",
  ],
  { env, stdio: "inherit" },
);
if (migrations.error || migrations.status !== 0) {
  console.error("Não foi possível preparar o banco de testes.");
  process.exit(migrations.status ?? 1);
}
const files = readdirSync("tests/integration")
  .filter((file) => file.endsWith(".test.ts"))
  .sort()
  .map((file) => path.join("tests/integration", file));
const result = spawnSync(
  process.execPath,
  ["--import", "tsx", "--test", "--test-concurrency=1", ...files],
  { env, stdio: "inherit" },
);
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
