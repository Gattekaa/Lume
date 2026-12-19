/** Real HTTP LAN origin; no flags that treat an insecure origin as secure.
 * Isolated Chrome contexts with mobile viewport, synthetic canvas source and native RTP.
 */
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const lan = process.env.BROWSER_LAN_ORIGIN;
assert.ok(lan, "Set BROWSER_LAN_ORIGIN to the Mac LAN frontend URL.");
const local = process.env.BROWSER_WEB_URL || "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
let owner, guest;
const errors = [];
async function connected(page) {
  await page.waitForURL("**/room/**");
  await page.getByText("Conectado", { exact: true }).waitFor();
}
async function closeRoom() {
  const leave = owner?.getByRole("button", { name: "Sair", exact: true });
  if (
    leave &&
    (await leave.count()) &&
    (await leave.isEnabled().catch(() => false))
  ) {
    owner.once("dialog", (dialog) => dialog.accept());
    await owner.getByRole("button", { name: "Sair", exact: true }).click();
    await owner.waitForURL((url) => url.pathname === "/");
  }
}
try {
  owner = await browser.newPage();
  guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await guest.addInitScript(() => {
    window.__lanPeers = [];
    const Native = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args);
        window.__lanPeers.push(this);
      }
    };
  });
  for (const page of [owner, guest])
    page.on("pageerror", (error) => errors.push(error.message));
  await owner.addInitScript(() => {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext("2d");
      let frame = 0;
      const timer = setInterval(() => {
        ctx.fillStyle = frame++ % 2 ? "#314638" : "#14291b";
        ctx.fillRect(0, 0, 640, 360);
      }, 50);
      const stream = canvas.captureStream(20);
      const track = stream.getVideoTracks()[0],
        stop = track.stop.bind(track);
      track.stop = () => {
        clearInterval(timer);
        stop();
      };
      return stream;
    };
  });
  await owner.goto(local + "/new");
  await connected(owner);
  const invite = await owner
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  const apiRequests = [];
  guest.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/") && request.method() === "POST")
      apiRequests.push(url.origin);
  });
  await guest.goto(lan + new URL(invite).pathname);
  await connected(guest);
  await guest.getByText("2 pessoas", { exact: true }).waitFor();
  assert.deepEqual(
    await guest.evaluate(() => ({
      secure: isSecureContext,
      uuid: typeof crypto.randomUUID,
      randomValues: typeof crypto.getRandomValues,
    })),
    { secure: false, uuid: "undefined", randomValues: "function" },
    "exercise actual HTTP LAN restrictions without secure-context overrides",
  );
  assert.ok(apiRequests.length > 0);
  assert.ok(
    apiRequests.every((origin) => origin === new URL(lan).origin),
    "LAN requests must stay on the page origin",
  );
  for (const page of [owner, guest])
    await page
      .getByRole("button", { name: "Mostrar chat", exact: true })
      .click();
  await guest
    .getByLabel("Mensagem", { exact: true })
    .fill("Fixture privada: chat pela rede local");
  await guest
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await expect(owner.getByRole("log")).toContainText(
    "Fixture privada: chat pela rede local",
  );
  await owner
    .getByLabel("Mensagem", { exact: true })
    .fill("Fixture privada: resposta do computador");
  await owner
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await expect(guest.getByRole("log")).toContainText(
    "Fixture privada: resposta do computador",
  );
  assert.equal(
    await guest.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await owner
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  const received = () =>
    guest.waitForFunction(
      () => {
        const v = document.querySelector("video");
        return (
          v?.videoWidth === 640 &&
          v.videoHeight === 360 &&
          !v.paused &&
          v.readyState >= 2
        );
      },
      null,
      { timeout: 20000 },
    );
  await received();
  const beforeRetry = await guest.evaluate(() => window.__lanPeers.length);
  await guest
    .getByRole("button", { name: "Configurações da sala", exact: true })
    .click();
  await guest
    .getByRole("button", { name: "Reconectar mídia", exact: true })
    .click();
  await guest.waitForFunction(
    (count) =>
      window.__lanPeers.length > count &&
      window.__lanPeers.at(-1).connectionState === "connected",
    beforeRetry,
    { timeout: 20000 },
  );
  await received();
  await closeRoom();
  assert.deepEqual(errors, []);
  console.log(
    "PASS localhost host and mobile-size HTTP LAN guest: Mac API, presence, bidirectional chat, native RTP video, media retry and cleanup; no randomUUID or secure-context override",
  );
  // Also exercise room creation and watch commands from the HTTP LAN origin.
  await owner.goto(lan + "/new");
  await connected(owner);
  await owner.evaluate(() =>
    window.postMessage(
      {
        source: "entre-extension",
        type: "command",
        watch: {
          content: "https://archive.org/details/lume-fixture",
          position: 3,
          playing: true,
          buffering: false,
        },
      },
      location.origin,
    ),
  );
  await expect(
    owner.getByRole("status", { name: "Status da sincronização" }),
  ).toHaveText("Reproduzindo no player externo");
  await closeRoom();
  assert.deepEqual(errors, []);
  console.log(
    "PASS HTTP LAN host: automatic room creation and external playback status",
  );
} catch (error) {
  console.error(
    JSON.stringify({
      errors,
      ownerStatus: await owner?.getByRole("status").allTextContents(),
      guestStatus: await guest?.getByRole("status").allTextContents(),
    }),
  );
  throw error;
} finally {
  await closeRoom().catch(() => {});
  await browser.close();
}
