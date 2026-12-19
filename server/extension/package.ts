import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";

const files = [
  "manifest.json",
  "background.js",
  "room.js",
  "player.js",
  "popup.html",
  "popup.js",
  "popup.css",
  "fonts/geist.woff2",
  "fonts/OFL.txt",
] as const;

/** Package only extension assets, with access limited to the downloading app. */
export async function createExtensionPackage(roomOrigin: string) {
  const url = new URL(roomOrigin);
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Unsupported room origin.");

  const entries = await Promise.all(
    files.map(
      async (file) =>
        [
          `lume-extension/${file}`,
          await readFile(join(process.cwd(), "extension", file)),
        ] as const,
    ),
  );
  const config = `globalThis.LUME_EXTENSION_CONFIG = ${JSON.stringify({ roomOrigins: [url.origin] })};\n`;

  return zipSync(
    {
      ...Object.fromEntries(entries),
      "lume-extension/config.js": strToU8(config),
    },
    { level: 6 },
  );
}
