import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const contexts = [];
await fs.mkdir("work/screenshots", { recursive: true });
async function context(options = {}) {
  const c = await browser.newContext(options);
  contexts.push(c);
  c.setDefaultTimeout(15000);
  return c;
}
async function fullscreen(page) {
  await page.getByRole("button", { name: "Tela cheia", exact: true }).click();
  await page.waitForFunction(() => document.fullscreenElement?.id === "main");
  await expect(page.locator("#room-shell")).toHaveAttribute(
    "data-expanded",
    "true",
  );
}
async function choose(page, name) {
  const radio = page.getByRole("radio", { name, exact: true });
  if (await radio.count()) {
    await radio.locator("..").click();
    await expect(radio).toBeChecked();
  } else {
    const field = page.getByRole("combobox", {
      name: "Resolução",
      exact: true,
    });
    await field.click();
    await page.getByRole("option", { name, exact: true }).click();
    await expect(field).toHaveText(name);
  }
}

let host;
try {
  const c = await context({ viewport: { width: 1440, height: 1000 } });
  await c.addInitScript(() => {
    window.peers = [];
    window.captureRequests = [];
    window.appliedCaptureConstraints = [];
    const Native = RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args);
        window.peers.push(this);
      }
    };
    // Original canvas source with real native RTP; no OS capture/private screen access.
    navigator.mediaDevices.getDisplayMedia = async (options) => {
      window.captureRequests.push(options);
      const canvas = document.createElement("canvas");
      canvas.width = 1920;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      let frame = 0;
      const timer = setInterval(() => {
        ctx.fillStyle = "#182026";
        ctx.fillRect(0, 0, 1920, 1080);
        ctx.fillStyle = "#dbe9e0";
        ctx.font = "42px sans-serif";
        ctx.fillText("Native RTP quality regression · " + frame++, 80, 90);
        for (let y = 150; y < 1000; y += 36) {
          ctx.fillStyle = y % 72 ? "#78988a" : "#b4c8bb";
          ctx.fillRect(80, y, 1500 - (frame % 12) * 16, 2);
        }
      }, 33);
      const stream = canvas.captureStream(30);
      const audio = new AudioContext();
      const tone = audio.createOscillator(),
        output = audio.createMediaStreamDestination();
      tone.connect(output);
      tone.start();
      stream.addTrack(output.stream.getAudioTracks()[0]);
      const audioTrack = stream.getAudioTracks()[0],
        stopAudio = audioTrack.stop.bind(audioTrack);
      audioTrack.stop = () => {
        stopAudio();
        void audio.close().catch(() => {});
      };
      const track = stream.getVideoTracks()[0];
      const apply = track.applyConstraints.bind(track);
      track.applyConstraints = async (c) => {
        window.appliedCaptureConstraints.push(c);
        return apply(c);
      };
      const stop = track.stop.bind(track);
      track.stop = () => {
        clearInterval(timer);
        stop();
      };
      return stream;
    };
  });
  host = await c.newPage();
  const errors = [];
  host.on("pageerror", (e) => errors.push(e.message));
  await host.goto("http://localhost:3000/new");
  await host.waitForURL("**/room/**");
  await host.getByText("Conectado", { exact: true }).waitFor();
  const url = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  const guestContext = await context({
    viewport: { width: 1440, height: 1000 },
  });
  const guest = await guestContext.newPage();
  guest.on("pageerror", (e) => errors.push(e.message));
  await guest.goto(url);
  await guest.waitForURL("**/room/**");
  await guest.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 20000 },
  );
  assert.equal(
    await host.evaluate(() => window.captureRequests[0].video.width),
    undefined,
  );
  assert.equal(
    await host.evaluate(() => window.captureRequests[0].video.resizeMode),
    "none",
  );
  assert.equal(
    await host.evaluate(() => window.captureRequests[0].video.frameRate),
    undefined,
  );
  assert.equal(
    await host.evaluate(() => window.captureRequests[0].systemAudio),
    "exclude",
  );
  assert.equal(
    await host.evaluate(() => window.captureRequests[0].windowAudio),
    "window",
  );
  assert.equal(
    await host.evaluate(() => window.captureRequests[0].audio.restrictOwnAudio),
    true,
  );
  await expect
    .poll(() =>
      host.evaluate(() =>
        window.peers
          .flatMap((p) => p.getSenders())
          .filter((s) => s.track?.kind === "video")
          .map((s) => s.getParameters().encodings[0]?.maxBitrate),
      ),
    )
    .toEqual([24000000]);
  await expect
    .poll(() =>
      host.evaluate(
        () =>
          window.peers
            .flatMap((p) => p.getSenders())
            .find((s) => s.track?.kind === "video")?.track.contentHint,
      ),
    )
    .toBe("motion");
  assert.equal(
    await host.evaluate(
      () =>
        window.peers
          .flatMap((p) => p.getSenders())
          .find((s) => s.track?.kind === "video")
          .getParameters().encodings[0].maxFramerate,
    ),
    undefined,
  );
  await expect(
    guest.getByText(/Sem gravação · Uma pessoa apresenta/),
  ).toHaveCount(0);
  const captureConstraintCount = await host.evaluate(
    () => window.appliedCaptureConstraints.length,
  );
  await expect(
    host.getByRole("button", { name: "Configurações do player", exact: true }),
  ).toHaveCount(0);
  const quality = await guest
    .locator("video")
    .evaluate((v) => ({ width: v.videoWidth, height: v.videoHeight }));
  console.log(
    "PASS native decoded video",
    quality,
    "Original capture; Automatic reception, per-viewer FPS and 24 Mb/s ceiling",
  );
  await expect(
    guest
      .getByRole("banner")
      .getByRole("button", { name: "Tela cheia", exact: true }),
  ).toHaveCount(0);
  await expect(
    guest
      .getByRole("toolbar", { name: "Controles do player" })
      .getByRole("button", { name: "Tela cheia", exact: true }),
  ).toBeVisible();
  await host.getByRole("button", { name: "Mostrar chat", exact: true }).click();
  await guest
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  const streamId = await guest.locator("video").evaluate((v) => v.srcObject.id);
  await guest
    .getByLabel("Mensagem", { exact: true })
    .fill("Rascunho preservado");
  await fullscreen(guest);
  await expect(guest.getByRole("banner")).toBeHidden();
  await expect(
    guest.getByRole("status", { name: "Status da sincronização", exact: true }),
  ).toBeHidden();
  await expect(
    guest
      .getByRole("toolbar")
      .getByRole("button", { name: "Microfone", exact: true }),
  ).toBeVisible();
  await expect(
    guest
      .getByRole("toolbar")
      .getByRole("button", { name: "Sair", exact: true }),
  ).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Pessoas", exact: true }),
  ).toBeHidden();
  await expect(guest.getByText(/Recebendo 1920×1080/)).toBeHidden();
  await guest.getByRole("region", { name: "Palco principal" }).hover();
  const volume = guest.getByRole("slider", { name: "Volume da transmissão" });
  await expect(volume).toBeEnabled();
  await volume.fill("37");
  await expect
    .poll(() => guest.locator("video").evaluate((v) => v.volume))
    .toBe(0.37);
  await guest
    .getByRole("button", { name: "Silenciar transmissão", exact: true })
    .click();
  assert.equal(await guest.locator("video").evaluate((v) => v.muted), true);
  await guest
    .getByRole("button", { name: "Ativar som da transmissão", exact: true })
    .click();
  assert.equal(await guest.locator("video").evaluate((v) => v.muted), false);
  await guest.locator("video").click({ position: { x: 100, y: 100 } });
  await expect(
    guest.getByRole("toolbar", { name: "Controles do player" }),
  ).toHaveCSS("opacity", "0", { timeout: 6000 });
  await guest.locator("video").hover({ position: { x: 130, y: 120 } });
  await expect(
    guest.getByRole("toolbar", { name: "Controles do player" }),
  ).toHaveCSS("opacity", "1");
  await expect(
    guest.getByRole("complementary", { name: "Chat e participantes" }),
  ).toBeVisible();
  await guest.screenshot({ path: "work/screenshots/fullscreen-chat.png" });
  await guest
    .getByRole("button", { name: "Ocultar chat", exact: true })
    .click();
  await expect(guest.locator("#room-sidebar")).toBeHidden();
  const large = await guest
    .getByRole("region", { name: "Palco principal" })
    .boundingBox();
  assert.ok(large.width > 1300, "hidden chat expands the stage");
  await guest.screenshot({ path: "work/screenshots/fullscreen-video.png" });
  await guest
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await expect(guest.getByLabel("Mensagem", { exact: true })).toHaveValue(
    "Rascunho preservado",
  );
  await guest
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await host.getByText("Rascunho preservado", { exact: true }).waitFor();
  assert.equal(
    await guest.locator("video").evaluate((v) => v.srcObject.id),
    streamId,
    "fullscreen/chat never remount the received media",
  );
  await guest
    .getByRole("button", { name: "Sair da tela cheia", exact: true })
    .click();
  await guest.waitForFunction(() => document.fullscreenElement === null);
  await expect(guest.locator("#room-shell")).toHaveAttribute(
    "data-expanded",
    "false",
  );
  await guest
    .getByRole("toolbar")
    .getByRole("button", { name: "Configurações do player", exact: true })
    .click();
  await choose(guest, "1080p · Alta qualidade");
  await choose(guest, "60 FPS");
  await expect
    .poll(() =>
      host.evaluate(
        () =>
          window.peers
            .flatMap((p) => p.getSenders())
            .find((s) => s.track?.kind === "video")
            ?.getParameters().encodings[0]?.maxFramerate,
      ),
    )
    .toBe(60);
  assert.equal(
    await host.evaluate(() => window.appliedCaptureConstraints.length),
    captureConstraintCount,
  );
  assert.equal(
    await host.evaluate(
      () =>
        window.peers
          .flatMap((p) => p.getSenders())
          .find((s) => s.track?.kind === "video").track.contentHint,
    ),
    "motion",
  );
  await guest
    .getByRole("button", {
      name: "Fechar configurações do player",
      exact: true,
    })
    .click();
  await fullscreen(guest);
  await guest
    .getByRole("button", { name: "Configurações do player", exact: true })
    .click();
  assert.equal(
    await guest
      .getByRole("dialog", { name: "Configurações do player", exact: true })
      .evaluate((e) => document.fullscreenElement.contains(e)),
    true,
  );
  await choose(guest, "Nitidez");
  await expect
    .poll(() =>
      host.evaluate(
        () =>
          window.peers
            .flatMap((p) => p.getSenders())
            .find((s) => s.track?.kind === "video")
            ?.getParameters().degradationPreference,
      ),
    )
    .toBe("maintain-resolution");
  await choose(guest, "Fluidez");
  await choose(guest, "720p · Economia");
  await expect
    .poll(() =>
      host.evaluate(
        () =>
          window.peers
            .flatMap((p) => p.getSenders())
            .find((s) => s.track?.kind === "video")
            ?.getParameters().encodings[0]?.maxBitrate,
      ),
    )
    .toBe(3750000);
  assert.equal(
    await host.evaluate(() => window.appliedCaptureConstraints.length),
    captureConstraintCount,
  );
  assert.equal(
    await host.evaluate(
      () =>
        window.peers
          .flatMap((p) => p.getSenders())
          .find((s) => s.track?.kind === "video")
          .getParameters().encodings[0].scaleResolutionDownBy,
    ),
    1.5,
  );
  assert.equal(
    await host.evaluate(
      () =>
        window.peers
          .flatMap((p) => p.getSenders())
          .find((s) => s.track?.kind === "video")
          .getParameters().encodings[0].maxFramerate,
    ),
    60,
    "resolution selection preserves receive FPS",
  );
  await choose(guest, "30 FPS");
  await expect
    .poll(() =>
      host.evaluate(
        () =>
          window.peers
            .flatMap((p) => p.getSenders())
            .find((s) => s.track?.kind === "video")
            ?.getParameters().encodings[0]?.maxFramerate,
      ),
    )
    .toBe(30);
  await choose(guest, "Automático");
  await expect
    .poll(() =>
      host.evaluate(
        () =>
          window.peers
            .flatMap((p) => p.getSenders())
            .find((s) => s.track?.kind === "video")
            ?.getParameters().encodings[0]?.maxFramerate,
      ),
    )
    .toBe(undefined);
  assert.equal(
    await host.evaluate(() => window.appliedCaptureConstraints.length),
    captureConstraintCount,
    "receiver preferences never mutate source constraints",
  );
  await expect
    .poll(() =>
      host.evaluate(
        () =>
          window.peers
            .flatMap((p) => p.getSenders())
            .find((s) => s.track?.kind === "video")
            ?.getParameters().encodings[0]?.maxBitrate,
      ),
    )
    .toBe(2500000);
  assert.equal(
    await host.evaluate(
      () =>
        window.peers
          .flatMap((p) => p.getSenders())
          .find((s) => s.track?.kind === "video")
          .getParameters().degradationPreference,
    ),
    "maintain-framerate",
  );
  const audit = await new AxeBuilder({ page: guest })
    .include("[data-player-popover]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    audit.violations.map((item) => item.id),
    [],
    "quality popover must pass automated accessibility checks",
  );
  await guest.screenshot({ path: "work/screenshots/fullscreen-quality.png" });
  await guest.waitForTimeout(3000);
  await expect(guest.getByRole("toolbar")).toHaveCSS("opacity", "1");
  await guest.keyboard.press("Escape");
  await expect(
    guest.getByRole("dialog", { name: "Configurações do player", exact: true }),
  ).toBeHidden();
  await expect(
    guest.getByRole("button", { name: "Configurações do player", exact: true }),
  ).toBeFocused();
  await guest.evaluate(() => document.exitFullscreen());
  await expect(guest.locator("#room-shell")).toHaveAttribute(
    "data-expanded",
    "false",
  );
  assert.equal(
    await host.evaluate(() => window.captureRequests.length),
    1,
    "profile changes do not prompt another capture",
  );
  console.log(
    "PASS clean player fullscreen, local volume/mute, chat hide/show+send, preserved stream/draft, exit event and live quality profiles",
  );
  // Explicit unsupported-browser fixture: CSS expanded mode and Escape cleanup.
  const mobileContext = await context({
    viewport: { width: 390, height: 844 },
  });
  await mobileContext.addInitScript(() =>
    Object.defineProperty(document, "fullscreenEnabled", { get: () => false }),
  );
  const mobile = await mobileContext.newPage();
  await mobile.goto(url);
  await mobile.waitForURL("**/room/**");
  await mobile.getByText("Conectado", { exact: true }).waitFor();
  // The mobile menu belongs to the receiving video, after its stream arrives.
  await mobile.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 25000 },
  );
  await expect(
    mobile.getByRole("button", {
      name: "Configurações do player",
      exact: true,
    }),
  ).toBeVisible({ timeout: 15000 });
  await mobile
    .getByRole("button", { name: "Configurações do player", exact: true })
    .click();
  const mobileQuality = mobile.getByRole("dialog", {
    name: "Configurações do player",
    exact: true,
  });
  await expect(mobileQuality).toBeVisible();
  await expect(
    mobile.getByRole("combobox", { name: "Resolução", exact: true }),
  ).toBeFocused();
  await mobile.keyboard.press("ArrowDown");
  await expect(
    mobile.getByRole("option", { name: "Automático", exact: true }),
  ).toBeFocused();
  await mobile.keyboard.press("ArrowDown");
  await expect(
    mobile.getByRole("option", { name: "Original", exact: true }),
  ).toBeFocused();
  await mobile.keyboard.press("ArrowDown");
  await expect(
    mobile.getByRole("option", { name: "720p · Economia", exact: true }),
  ).toBeFocused();
  await mobile.keyboard.press("Enter");
  await expect(
    mobile.getByRole("combobox", { name: "Resolução", exact: true }),
  ).toHaveText("720p · Economia");
  await expect(
    mobile
      .getByRole("radio", { name: "Automático", exact: true })
      .locator(".."),
  ).toBeInViewport();
  await expect(mobile.getByText("Fluidez", { exact: true })).toBeInViewport();
  await choose(mobile, "30 FPS");
  await choose(mobile, "Nitidez");
  await choose(mobile, "Automático");
  const qualityBox = await mobileQuality.boundingBox();
  assert.ok(
    qualityBox.x >= 0 &&
      qualityBox.y >= 0 &&
      qualityBox.x + qualityBox.width <= 390 &&
      qualityBox.y + qualityBox.height <= 844,
  );
  await mobile.screenshot({
    path: "work/screenshots/player-settings-mobile.png",
  });
  await mobile.keyboard.press("Escape");
  await expect(
    mobile.getByRole("button", {
      name: "Configurações do player",
      exact: true,
    }),
  ).toBeFocused();
  await mobile
    .getByRole("button", { name: "Expandir palco", exact: true })
    .click();
  await expect(mobile.locator("#room-shell")).toHaveAttribute(
    "data-expanded",
    "true",
  );
  assert.equal(await mobile.evaluate(() => document.fullscreenElement), null);
  await expect(mobile.locator("#room-sidebar")).toBeHidden();
  await mobile
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await mobile
    .getByRole("button", { name: "Fechar chat", exact: true })
    .click();
  await expect(mobile.locator("#room-sidebar")).toBeHidden();
  await mobile.keyboard.press("Escape");
  await expect(mobile.locator("#room-shell")).toHaveAttribute(
    "data-expanded",
    "false",
  );
  assert.equal(await mobile.evaluate(() => document.body.style.overflow), "");
  console.log(
    "PASS unsupported/mobile expanded fallback, close chat and Escape restore",
  );
  await expect(
    guest.getByRole("button", { name: "Assistir junto", exact: true }),
  ).toHaveCount(0);
  await expect(
    guest.getByRole("heading", { name: "Player da sala" }),
  ).toHaveCount(0);
  assert.deepEqual(errors, []);
  host.once("dialog", (d) => d.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL("http://localhost:3000/");
} catch (error) {
  console.log(
    "DIAGNOSTIC",
    await host?.evaluate(() => ({
      status: document.querySelector("header")?.innerText,
      stage: document.querySelector('[aria-label="Palco principal"]')
        ?.innerText,
      video: document.querySelector("video")?.videoWidth,
    })),
  );
  throw error;
} finally {
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
}
