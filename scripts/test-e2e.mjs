import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const suffix = ".browser.mjs";
// These checks require extra browsers, LAN configuration or native-capture support.
const specialized = new Set([
  "errors",
  "archive",
  "automatic-sharing",
  "hydration",
  "lan",
  "media-browsers",
  "motion-quality",
  "native-text-quality",
  "tab-audio-isolation",
]);
const available = readdirSync(path.join(root, "tests"))
  .filter((file) => file.endsWith(suffix))
  .map((file) => file.slice(0, -suffix.length))
  .sort();
const args = process.argv.slice(2);
if (args.includes("--list")) {
  console.log(
    "Padrão:\n" + available.filter((name) => !specialized.has(name)).join("\n"),
  );
  console.log(
    "\nEspecializados (execução explícita):\n" +
      available.filter((name) => specialized.has(name)).join("\n"),
  );
  process.exit(0);
}
const selected = args.length
  ? [...new Set(args)]
  : available.filter((name) => !specialized.has(name));
const unknown = selected.filter((name) => !available.includes(name));
if (unknown.length) {
  console.error(
    "Cenário desconhecido: " +
      unknown.join(", ") +
      ". Consulte npm run test:e2e -- --list.",
  );
  process.exit(1);
}
if (!selected.length) {
  console.error("Nenhum teste de navegador encontrado.");
  process.exit(1);
}
for (const name of selected) {
  console.log(`\n[e2e] ${name}`);
  const result = spawnSync(
    process.execPath,
    [path.join(root, "tests", name + suffix)],
    {
      cwd: root,
      env: process.env,
      stdio: "inherit",
    },
  );
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(
      `[e2e] ${name} falhou${result.signal ? ` (${result.signal})` : ""}.`,
    );
    process.exit(result.status ?? 1);
  }
}
console.log(`\n[e2e] ${selected.length} cenário(s) passaram.`);
