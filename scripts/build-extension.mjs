import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { writeFile, mkdir, copyFile } from "node:fs/promises";
const result = await postcss([tailwind()]).process(
  '@import "tailwindcss" source(none); @source "./popup.html";',
  { from: "extension/tailwind.css", to: "extension/popup.css" },
);
await mkdir("extension/fonts", { recursive: true });
await copyFile(
  "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  "extension/fonts/geist.woff2",
);
await copyFile(
  "node_modules/@fontsource-variable/geist/LICENSE",
  "extension/fonts/OFL.txt",
);
await writeFile(
  "extension/popup.css",
  '@font-face{font-family:Geist;src:url(./fonts/geist.woff2) format("woff2");font-weight:100 900;font-display:swap;}\n' +
    result.css,
);
