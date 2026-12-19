/** Three isolated viewers with synthetic source + real RTP. Tests sender-side
 * encoding requested by each receiver, not CSS resizing or full-quality download.
 */
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const contexts = [],
  errors = [];
let host;
async function page(source = false, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport });
  contexts.push(context);
  await context.addInitScript((source) => {
    window.rtcPeers = [];
    window.captureCalls = [];
    window.captureConstraints = [];
    window.sourceTracks = [];
    window.cloneTracks = [];
    function observe(pc, channel) {
      channel.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === "playback-preferences")
            pc.preferences = message.preferences;
        } catch {}
      });
    }
    const Native = RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args);
        window.rtcPeers.push(this);
        this.addEventListener("datachannel", (event) =>
          observe(this, event.channel),
        );
      }
      createDataChannel(...args) {
        const channel = super.createDataChannel(...args);
        observe(this, channel);
        return channel;
      }
    };
    const clone = MediaStreamTrack.prototype.clone;
    MediaStreamTrack.prototype.clone = function () {
      const copy = clone.call(this);
      window.cloneTracks.push(copy);
      return copy;
    };
    if (source)
      navigator.mediaDevices.getDisplayMedia = async (options) => {
        window.captureCalls.push(options);
        const canvas = document.createElement("canvas");
        canvas.width = 1920;
        canvas.height = 1080;
        window.sourceCanvas = canvas;
        const ctx = canvas.getContext("2d");
        let frame = 0;
        const timer = setInterval(() => {
          ctx.fillStyle = "#102118";
          ctx.fillRect(0, 0, 1920, 1080);
          for (let row = 0; row < 16; row++) {
            ctx.fillStyle =
              "hsl(" + ((frame * 3 + row * 17) % 360) + " 55% 40%)";
            ctx.fillRect(
              ((frame * 19 + row * 110) % 2100) - 200,
              row * 64,
              450,
              48,
            );
            ctx.fillStyle = "#eef0f2";
            ctx.font = "25px Arial";
            ctx.fillText(
              "Private receiver fixture " + frame + " · " + row,
              50,
              row * 64 + 35,
            );
          }
          frame++;
        }, 33);
        const stream = canvas.captureStream(30),
          track = stream.getVideoTracks()[0],
          apply = track.applyConstraints.bind(track),
          stop = track.stop.bind(track);
        window.sourceTracks.push(track);
        track.applyConstraints = async (options) => {
          window.captureConstraints.push(options);
          return apply(options);
        };
        track.stop = () => {
          clearInterval(timer);
          stop();
        };
        return stream;
      };
  }, source);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  return page;
}
async function connected(page) {
  await page.waitForURL("**/room/**");
  await page.getByText("Conectado", { exact: true }).waitFor();
}
async function settings(page) {
  await page
    .getByRole("button", { name: "Configurações do player", exact: true })
    .click();
}
async function quality(page, label) {
  const field = page.getByRole("combobox", { name: "Resolução", exact: true });
  await field.click();
  await page.getByRole("option", { name: label, exact: true }).click();
  await expect(field).toHaveText(label);
}
async function radio(page, label) {
  const input = page.getByRole("radio", { name: label, exact: true });
  await input.locator("..").click();
  await expect(input).toBeChecked();
}
async function sent(quality) {
  return host.evaluate((quality) => {
    const pc = window.rtcPeers.find(
        (p) =>
          p.connectionState === "connected" &&
          p.preferences?.quality === quality,
      ),
      sender = pc?.getSenders().find((s) => s.track?.kind === "video");
    if (!sender) return null;
    return {
      encoding: sender.getParameters().encodings[0],
      priority: sender.getParameters().degradationPreference,
      hint: sender.track.contentHint,
      trackId: sender.track.id,
    };
  }, quality);
}
async function decoded(page, width, height) {
  await page.waitForFunction(
    ({ width, height }) => {
      const v = document.querySelector("video");
      return v?.videoWidth === width && v.videoHeight === height && !v.paused;
    },
    { width, height },
    { timeout: 25000 },
  );
}
try {
  await fs.mkdir("work/screenshots", { recursive: true });
  host = await page(true);
  await host.goto("http://localhost:3000/new");
  await connected(host);
  await expect(
    host.getByRole("button", { name: "Configurações do player", exact: true }),
  ).toHaveCount(0);
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  const a = await page(true),
    b = await page();
  await a.goto(invite);
  await connected(a);
  await b.goto(invite);
  await connected(b);
  await a.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 25000 },
  );
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 25000 },
  );
  const captureConstraints = await host.evaluate(
    () => window.captureConstraints.length,
  );
  assert.equal(await host.evaluate(() => window.captureCalls.length), 1);
  assert.deepEqual(await host.evaluate(() => window.captureCalls[0].video), {
    resizeMode: "none",
  });
  await settings(a);
  await expect(
    a.getByRole("combobox", { name: "Resolução", exact: true }),
  ).toHaveText("Automático");
  await quality(a, "720p · Economia");
  await radio(a, "Nitidez");
  await radio(a, "30 FPS");
  await settings(b);
  await quality(b, "Original");
  await radio(b, "Nitidez");
  await expect
    .poll(async () => (await sent("economy"))?.encoding.scaleResolutionDownBy, {
      timeout: 15000,
    })
    .toBe(1.5);
  await expect
    .poll(async () => (await sent("original"))?.encoding.scaleResolutionDownBy)
    .toBe(1);
  await decoded(a, 1280, 720);
  await decoded(b, 1920, 1080);
  assert.equal((await sent("economy")).encoding.maxFramerate, 30);
  assert.equal((await sent("original")).encoding.maxFramerate, undefined);
  assert.notEqual(
    (await sent("economy")).trackId,
    (await sent("original")).trackId,
  );
  assert.ok(
    !(await host.evaluate(
      (ids) => ids.includes(window.sourceTracks[0].id),
      [(await sent("economy")).trackId, (await sent("original")).trackId],
    )),
  );
  const originalId = (await sent("original")).trackId;
  await radio(a, "60 FPS");
  await expect
    .poll(async () => (await sent("economy"))?.encoding.maxFramerate)
    .toBe(60);
  assert.equal((await sent("original")).encoding.maxFramerate, undefined);
  assert.equal((await sent("original")).trackId, originalId);
  assert.equal(
    await host.evaluate(() => window.captureConstraints.length),
    captureConstraints,
  );
  assert.deepEqual(
    await host
      .locator("video")
      .evaluate((v) => ({ width: v.videoWidth, height: v.videoHeight })),
    { width: 1920, height: 1080 },
  );
  await host.evaluate(() => {
    window.sourceCanvas.width = 2560;
    window.sourceCanvas.height = 1440;
  });
  await expect
    .poll(async () => (await sent("economy"))?.encoding.scaleResolutionDownBy, {
      timeout: 12000,
    })
    .toBe(2);
  await decoded(a, 1280, 720);
  await decoded(b, 2560, 1440);
  await host.evaluate(() => {
    window.sourceCanvas.width = 1920;
    window.sourceCanvas.height = 1080;
  });
  await expect
    .poll(async () => (await sent("economy"))?.encoding.scaleResolutionDownBy, {
      timeout: 12000,
    })
    .toBe(1.5);
  await decoded(b, 1920, 1080);
  console.log(
    "PASS two receivers get 720p and Original concurrently; independent FPS, cloned send tracks, original capture and no additional picker/constraints",
  );
  await radio(a, "Automático");
  await quality(a, "Automático");
  await radio(a, "Fluidez");
  const cdp = await a.context().newCDPSession(a);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditionsByRule", {
    offline: false,
    matchedNetworkConditions: [
      {
        urlPattern: "",
        latency: 30,
        downloadThroughput: 125000,
        uploadThroughput: 125000,
        packetQueueLength: 40,
      },
    ],
  });
  await a.waitForFunction(
    async () => {
      for (const pc of window.rtcPeers) {
        const stats = await pc.getStats();
        for (const s of stats.values())
          if (
            s.type === "inbound-rtp" &&
            s.kind === "video" &&
            s.framesDecoded > 0 &&
            s.frameWidth < 1280
          )
            return true;
      }
      return false;
    },
    null,
    { timeout: 30000 },
  );
  await decoded(b, 1920, 1080);
  const before = await a.evaluate(async () => {
    let count = 0;
    for (const pc of window.rtcPeers)
      (await pc.getStats()).forEach((s) => {
        if (s.type === "inbound-rtp" && s.kind === "video")
          count += s.framesDecoded || 0;
      });
    return count;
  });
  await expect
    .poll(
      () =>
        a.evaluate(async () => {
          let count = 0;
          for (const pc of window.rtcPeers)
            (await pc.getStats()).forEach((s) => {
              if (s.type === "inbound-rtp" && s.kind === "video")
                count += s.framesDecoded || 0;
            });
          return count;
        }),
      { timeout: 15000 },
    )
    .toBeGreaterThan(before);
  await cdp.send("Network.emulateNetworkConditionsByRule", {
    offline: false,
    matchedNetworkConditions: [],
  });
  await quality(a, "Original");
  await radio(a, "Nitidez");
  await decoded(a, 1920, 1080);
  await decoded(b, 1920, 1080);
  console.log(
    "PASS Automatic adapts a constrained receiver while the other stays Original; restoring manual Original works without changing capture",
  );
  // Reconnection must reapply the viewer's choice on a new generation/channel.
  await quality(a, "720p · Economia");
  await decoded(a, 1280, 720);
  await a
    .getByRole("button", {
      name: "Fechar configurações do player",
      exact: true,
    })
    .click();
  await a
    .getByRole("button", { name: "Configurações da sala", exact: true })
    .click();
  const peerCount = await a.evaluate(() => window.rtcPeers.length);
  await a
    .getByRole("button", { name: "Reconectar mídia", exact: true })
    .click();
  await a.waitForFunction(
    (count) =>
      window.rtcPeers.length > count &&
      window.rtcPeers.at(-1).connectionState === "connected",
    peerCount,
    { timeout: 20000 },
  );
  await decoded(a, 1280, 720);
  await decoded(b, 1920, 1080);
  await a.getByRole("button", { name: "Fechar", exact: true }).click();
  // Remote fullscreen and mobile menu keep reception controls; presenter has none.
  await b
    .getByRole("button", {
      name: "Fechar configurações do player",
      exact: true,
    })
    .click();
  await b.getByRole("button", { name: "Tela cheia", exact: true }).click();
  await b.waitForFunction(() => document.fullscreenElement?.id === "main");
  await settings(b);
  assert.equal(
    await b
      .getByRole("dialog", { name: "Configurações do player", exact: true })
      .evaluate((e) => document.fullscreenElement.contains(e)),
    true,
  );
  const audit = await new AxeBuilder({ page: b })
    .include("[data-player-popover]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    audit.violations.map((v) => v.id),
    [],
  );
  await b.screenshot({
    path: "work/screenshots/receiver-quality-fullscreen.png",
  });
  await b.keyboard.press("Escape");
  await b.evaluate(() => document.exitFullscreen());
  const mobile = await page(false, { width: 390, height: 844 });
  await mobile.goto(invite);
  await connected(mobile);
  // These assertions cover controls on the receiving player, after RTP arrives.
  await mobile.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 25000 },
  );
  await settings(mobile);
  await expect(
    mobile.getByRole("combobox", { name: "Resolução", exact: true }),
  ).toHaveText("Automático");
  await expect(mobile.getByText("Fluidez", { exact: true })).toBeInViewport();
  await expect(
    mobile
      .getByRole("radio", { name: "Automático", exact: true })
      .locator(".."),
  ).toBeInViewport();
  await quality(mobile, "1080p · Alta qualidade");
  await expect(
    mobile.getByRole("combobox", { name: "Resolução", exact: true }),
  ).toBeEnabled();
  await expect(
    mobile.getByText("A escolha será aplicada quando a transmissão conectar.", {
      exact: true,
    }),
  ).toHaveCount(0);
  await mobile.screenshot({
    path: "work/screenshots/receiver-quality-mobile.png",
  });
  assert.equal(await host.evaluate(() => window.captureCalls.length), 1);
  assert.equal(
    await host.evaluate(() => window.captureConstraints.length),
    captureConstraints,
  );
  await expect(
    host.getByRole("button", { name: "Configurações do player", exact: true }),
  ).toHaveCount(0);
  assert.deepEqual(errors, []);
  await host.getByRole("button", { name: "Parar tela", exact: true }).click();
  await a
    .getByRole("button", { name: "Pedir para apresentar", exact: true })
    .click();
  await host.getByRole("button", { name: "Mostrar chat", exact: true }).click();
  await host.getByRole("button", { name: /^Pessoas/ }).click();
  await host
    .getByRole("button", { name: "Permitir apresentar", exact: true })
    .click();
  await a
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await host.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 25000 },
  );
  await expect(
    a.getByRole("button", { name: "Configurações do player", exact: true }),
  ).toHaveCount(0);
  await settings(host);
  await quality(host, "720p · Economia");
  await radio(host, "Nitidez");
  await decoded(host, 1280, 720);
  assert.deepEqual(await a.evaluate(() => window.captureCalls[0].video), {
    resizeMode: "none",
  });
  assert.equal(await a.evaluate(() => window.captureCalls.length), 1);
  console.log(
    "PASS controls follow the viewer role when a guest presents; its previous receive preference never changes its original capture",
  );
  // A delayed native replacement rejection during closure must release the previous clone too.
  await a.evaluate(() => {
    window.pendingVideoReplacement = 0;
    const native = RTCRtpSender.prototype.replaceTrack;
    RTCRtpSender.prototype.replaceTrack = function (track) {
      const video = this.track?.kind === "video";
      const result = native.call(this, track);
      if (!video || track) return result;
      window.pendingVideoReplacement++;
      return result.then(
        () =>
          new Promise((resolve, reject) =>
            setTimeout(() => {
              window.pendingVideoReplacement--;
              reject(
                new DOMException(
                  "Fixture replacement interrupted by closure",
                  "InvalidStateError",
                ),
              );
            }, 250),
          ),
      );
    };
  });
  await a.getByRole("button", { name: "Parar tela", exact: true }).click();
  await a.waitForFunction(() => window.pendingVideoReplacement > 0);
  host.once("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL("http://localhost:3000/");
  await host.waitForFunction(() =>
    window.cloneTracks.every((track) => track.readyState === "ended"),
  );
  await a.waitForFunction(() =>
    window.cloneTracks.every((track) => track.readyState === "ended"),
  );
  console.log(
    "PASS receiver preferences survive retry; fullscreen/mobile controls, accessibility and clone cleanup; presenter never chooses viewer quality",
  );
} finally {
  if (
    host &&
    !host.isClosed() &&
    (await host.getByRole("button", { name: "Sair", exact: true }).count())
  ) {
    host.once("dialog", (d) => d.accept());
    await host
      .getByRole("button", { name: "Sair", exact: true })
      .click({ timeout: 2000 })
      .catch(() => {});
  }
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
