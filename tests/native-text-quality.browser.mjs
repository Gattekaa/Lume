import { createServer } from "node:http";
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
// A private synthetic tab is the only eligible capture target. No desktop capture,
// personal profile, real provider, or getDisplayMedia replacement is involved.
const title = "entre-native-text-fixture";
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(`<!doctype html><title>${title}</title><style>html,body{margin:0;background:#0d1117}canvas{display:block;width:1800px;height:1000px}</style><canvas width="3600" height="2000"></canvas><script>
const c=document.querySelector('canvas'),ctx=c.getContext('2d');ctx.fillStyle='#0d1117';ctx.fillRect(0,0,c.width,c.height);ctx.textBaseline='top';
for(let row=0;row<24;row++){ctx.font=(row%3===0?'600 ':'')+'32px Arial';ctx.fillStyle=row%3===0?'#eef0f2':row%3===1?'#5799e8':'#a8b3bf';ctx.fillText('Entre · texto nítido · abcdefghijklmnopqrstuvwxyz 0123456789 · '+row,60,60+row*65);}
setInterval(()=>{ctx.fillStyle=Date.now()%2?'#202a38':'#263346';ctx.fillRect(3550,1950,40,40)},250);
</script>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const sourceUrl = "http://127.0.0.1:" + server.address().port;
const captureBrowser =
  process.env.NATIVE_CAPTURE_BROWSER === "brave" ? "brave" : "chrome";
const browser = await chromium.launch({
  ...(captureBrowser === "brave"
    ? {
        executablePath:
          "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      }
    : { channel: "chrome" }),
  headless: true,
  args: [
    `--auto-select-tab-capture-source-by-title=${title}`,
    "--enable-usermedia-screen-capturing",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const viewerBrowser =
  captureBrowser === "brave"
    ? await chromium.launch({
        channel: "chrome",
        headless: true,
        args: ["--autoplay-policy=no-user-gesture-required"],
      })
    : browser;
const contexts = [];
await fs.mkdir("work/screenshots", { recursive: true });
let host;
const crop = { x: 60, y: 60, width: 1000, height: 240 };
function rmse(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d =
      0.299 * (a[i] - b[i]) +
      0.587 * (a[i + 1] - b[i + 1]) +
      0.114 * (a[i + 2] - b[i + 2]);
    sum += d * d;
  }
  return Math.sqrt(sum / (a.length / 4));
}
async function snapshot(page) {
  return page.locator("video").evaluate((video, crop) => {
    const c = document.createElement("canvas");
    c.width = crop.width;
    c.height = crop.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(
      video,
      (crop.x * video.videoWidth) / 3600,
      (crop.y * video.videoWidth) / 3600,
      (crop.width * video.videoWidth) / 3600,
      (crop.height * video.videoWidth) / 3600,
      0,
      0,
      c.width,
      c.height,
    );
    return {
      pixels: Array.from(ctx.getImageData(0, 0, c.width, c.height).data),
      png: c.toDataURL("image/png"),
    };
  }, crop);
}
async function save(name, sample) {
  await fs.writeFile(
    `work/screenshots/${name}.png`,
    Buffer.from(sample.png.split(",")[1], "base64"),
  );
}
try {
  const context = await browser.newContext({
    viewport: { width: 1800, height: 1000 },
    deviceScaleFactor: 2,
  });
  contexts.push(context);
  await context.addInitScript(() => {
    window.peers = [];
    window.captureCount = 0;
    const Native = RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args);
        window.peers.push(this);
      }
    };
    const capture = navigator.mediaDevices.getDisplayMedia.bind(
      navigator.mediaDevices,
    );
    window.captureConstraintCount = 0;
    navigator.mediaDevices.getDisplayMedia = async (options) => {
      window.captureCount++;
      const stream = await capture(options);
      window.rawCaptureTrack = stream.getVideoTracks()[0];
      const apply = window.rawCaptureTrack.applyConstraints.bind(
        window.rawCaptureTrack,
      );
      window.rawCaptureTrack.applyConstraints = async (options) => {
        window.captureConstraintCount++;
        return apply(options);
      };
      return stream;
    };
  });
  const source = await context.newPage();
  await source.goto(sourceUrl);
  const reference = await source.locator("canvas").evaluate((canvas, crop) => {
    const c = document.createElement("canvas");
    c.width = crop.width;
    c.height = crop.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(
      canvas,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      c.width,
      c.height,
    );
    return {
      pixels: Array.from(ctx.getImageData(0, 0, c.width, c.height).data),
      png: c.toDataURL("image/png"),
    };
  }, crop);
  await save("native-text-source", reference);
  host = await context.newPage();
  const errors = [];
  host.on("pageerror", (e) => errors.push(e.message));
  await host.goto("http://localhost:3000/new");
  await host.waitForURL("**/room/**");
  await host.getByText("Conectado", { exact: true }).waitFor();
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  const guestContext = await viewerBrowser.newContext({
    viewport: { width: 1800, height: 1000 },
  });
  contexts.push(guestContext);
  const guest = await guestContext.newPage();
  guest.on("pageerror", (e) => errors.push(e.message));
  await guest.goto(invite);
  await guest.waitForURL("**/room/**");
  await guest.getByText("Conectado", { exact: true }).waitFor();
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await host.getByRole("button", { name: "Parar tela", exact: true }).waitFor();
  await guest
    .getByRole("button", { name: "Configurações do player", exact: true })
    .click();
  await guest
    .getByRole("radio", { name: "Nitidez", exact: true })
    .locator("..")
    .click();
  await guest.getByRole("combobox", { name: "Resolução", exact: true }).click();
  await guest
    .getByRole("option", { name: "1080p · Alta qualidade", exact: true })
    .click();
  await guest
    .getByRole("button", {
      name: "Fechar configurações do player",
      exact: true,
    })
    .click();
  const constraintCount = await host.evaluate(
    () => window.captureConstraintCount,
  );
  const results = [];
  for (const [key, label, expected] of [
    ["1080", "1080p · Alta qualidade", 1800],
    ["original", "Original", 3400],
  ]) {
    if (key === "original") {
      await guest
        .getByRole("button", { name: "Configurações do player", exact: true })
        .click();
      await guest
        .getByRole("combobox", { name: "Resolução", exact: true })
        .click();
      await guest.getByRole("option", { name: label, exact: true }).click();
      await guest
        .getByRole("button", {
          name: "Fechar configurações do player",
          exact: true,
        })
        .click();
    }
    await host.waitForFunction(
      () => document.querySelector("video")?.videoWidth >= 3400,
      null,
      { timeout: 20000 },
    );
    await guest.waitForFunction(
      ({ key, width }) => {
        const w = document.querySelector("video")?.videoWidth;
        return w >= width && (key !== "1080" || w <= 1920);
      },
      { key, width: expected },
      { timeout: 20000 },
    );
    await guest.waitForTimeout(1500);
    const local = await snapshot(host),
      remote = await snapshot(guest);
    await save(`native-text-${key}-capture`, local);
    await save(`native-text-${key}-guest`, remote);
    const nativeStats = await host.evaluate(async () => {
      const pc = window.peers.find((p) => p.connectionState === "connected");
      const stats = await pc.getStats();
      let out, source;
      stats.forEach((s) => {
        if (
          s.type === "outbound-rtp" &&
          s.kind === "video" &&
          s.framesEncoded > 0
        )
          out = s;
        if (s.type === "media-source" && s.kind === "video") source = s;
      });
      const track = pc
        .getSenders()
        .find((s) => s.track?.kind === "video").track;
      return {
        capture: {
          width: window.rawCaptureTrack.getSettings().width,
          height: window.rawCaptureTrack.getSettings().height,
          resizeMode: window.rawCaptureTrack.getSettings().resizeMode,
        },
        source: { width: source?.width, height: source?.height },
        encoded: { width: out?.frameWidth, height: out?.frameHeight },
        targetBitrate: out?.targetBitrate,
        limitation: out?.qualityLimitationReason,
        averageQP: out?.framesEncoded
          ? out.qpSum / out.framesEncoded
          : undefined,
        contentHint: track.contentHint,
      };
    });
    const received = await guest
      .locator("video")
      .evaluate((v) => ({ width: v.videoWidth, height: v.videoHeight }));
    const result = {
      profile: key,
      captureRmse: rmse(reference.pixels, local.pixels),
      receivedRmse: rmse(reference.pixels, remote.pixels),
      received,
      ...nativeStats,
    };
    results.push(result);
    console.log(JSON.stringify(result));
  }
  const [scaled, original] = results;
  assert.equal(original.capture.resizeMode, "none");
  assert.equal(original.contentHint, "text");
  assert.ok(original.capture.width >= 3400);
  assert.equal(original.encoded.width, original.capture.width);
  assert.equal(original.received.width, original.encoded.width);
  assert.equal(
    original.capture.width,
    scaled.capture.width,
    "receiver selection never resizes the source",
  );
  assert.ok(
    Math.abs(original.captureRmse - scaled.captureRmse) < 1,
    "source preview stays equally sharp for both receiver choices",
  );
  assert.equal(
    await host.evaluate(() => window.captureConstraintCount),
    constraintCount,
    "receiver selection never changes capture constraints",
  );
  assert.ok(
    original.receivedRmse < scaled.receivedRmse * 0.7,
    "decoded original text must improve substantially at the same displayed size",
  );
  assert.equal(
    await host.evaluate(() => window.captureCount),
    1,
    "quality switch reuses native capture",
  );
  assert.deepEqual(errors, []);
  await fs.writeFile(
    `work/native-text-quality-report-${captureBrowser}.json`,
    JSON.stringify(
      { sourcePixels: { width: 3600, height: 2000 }, results },
      null,
      2,
    ),
  );
  console.log(
    "PASS native capture stays original for both receiver choices; received Original improves text, no capture/constraint changes and native RTP",
  );
  host.once("dialog", (d) => d.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL("http://localhost:3000/");
} catch (error) {
  if (host)
    console.error(
      "Fixture native quality diagnostic",
      await host
        .evaluate(async () => {
          const values = [];
          for (const pc of window.peers || []) {
            if (pc.connectionState !== "connected") continue;
            const stats = await pc.getStats();
            stats.forEach((s) => {
              if (s.type === "outbound-rtp" && s.kind === "video")
                values.push({
                  width: s.frameWidth,
                  height: s.frameHeight,
                  fps: s.framesPerSecond,
                  targetBitrate: s.targetBitrate,
                  limitation: s.qualityLimitationReason,
                  framesEncoded: s.framesEncoded,
                });
            });
            for (const sender of pc.getSenders())
              if (sender.track?.kind === "video")
                values.push({
                  capture: sender.track.getSettings(),
                  params: sender.getParameters().encodings,
                  preference: sender.getParameters().degradationPreference,
                });
          }
          return values;
        })
        .catch(() => []),
    );
  throw error;
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  if (viewerBrowser !== browser) await viewerBrowser.close();
  await browser.close();
  server.close();
}
