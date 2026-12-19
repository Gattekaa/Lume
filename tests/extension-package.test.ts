import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { strFromU8, unzipSync } from "fflate";
import { createExtensionPackage } from "../server/extension/package";

test("download contains a loadable MV3 package with all popup assets and only the downloading app origin", async () => {
  const files = unzipSync(await createExtensionPackage("https://lume.example"));
  const root = "lume-extension/";
  const text = (file: string) => strFromU8(files[root + file]);
  const manifest = JSON.parse(text("manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(files[root + manifest.background.service_worker]);
  const popup = text(manifest.action.default_popup);
  for (const [, file] of popup.matchAll(/(?:src|href)="([^"#]+)"/g))
    assert.ok(files[root + file], `Missing popup asset: ${file}`);
  assert.ok(popup.indexOf('src="config.js"') < popup.indexOf('src="popup.js"'));
  assert.ok(files[root + "fonts/geist.woff2"].length > 0);
  assert.ok(files[root + "fonts/OFL.txt"]);
  assert.ok(
    Object.keys(files).every(
      (file) => file.startsWith(root) && !file.includes(".."),
    ),
  );
  assert.equal(
    Object.keys(files).some((file) =>
      /(?:\.env|node_modules|server\/)/.test(file),
    ),
    false,
  );
  const context: { LUME_EXTENSION_CONFIG?: { roomOrigins: string[] } } = {};
  runInNewContext(text("config.js"), context);
  assert.deepEqual(Array.from(context.LUME_EXTENSION_CONFIG!.roomOrigins), [
    "https://lume.example",
  ]);
});

test("packaged popup accepts its app origin and refuses another site before injecting scripts", async () => {
  const files = unzipSync(await createExtensionPackage("https://lume.example"));
  for (const origin of ["https://lume.example", "https://other.example"]) {
    const elements = Object.fromEntries(
      ["status", "room", "player", "disconnect"].map((id) => [
        "#" + id,
        { textContent: "", onclick: async () => {} },
      ]),
    );
    const injected: string[] = [];
    const context = {
      URL,
      document: { querySelector: (selector: string) => elements[selector] },
      chrome: {
        tabs: { query: async () => [{ id: 1, url: origin + "/room/test" }] },
        storage: { session: { get: async () => ({}), set: async () => {} } },
        scripting: {
          executeScript: async ({ files }: { files: string[] }) =>
            injected.push(...files),
        },
      },
    };
    runInNewContext(strFromU8(files["lume-extension/config.js"]), context);
    runInNewContext(strFromU8(files["lume-extension/popup.js"]), context);
    await elements["#room"].onclick();
    assert.deepEqual(
      injected,
      origin === "https://lume.example" ? ["room.js"] : [],
    );
    if (origin !== "https://lume.example")
      assert.match(elements["#status"].textContent, /site de onde você baixou/);
  }
});
