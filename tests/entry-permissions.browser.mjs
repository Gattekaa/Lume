/** Entry loading uses delayed real requests; presentation approval uses two native Chrome contexts. */
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs/promises";

const origin = process.env.BROWSER_WEB_URL || "http://localhost:3000";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const contexts = [];
const errors = [];
await fs.mkdir("work/screenshots", { recursive: true });

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

async function page(viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport });
  contexts.push(context);
  await context.addInitScript(() => {
    window.captureCalls = [];
    window.captureTracks = [];
    window.captureMode = "success";
    navigator.mediaDevices.getDisplayMedia = async () => {
      window.captureCalls.push({ activation: navigator.userActivation.isActive });
      if (window.captureMode === "cancel")
        throw new DOMException("Fixture cancellation", "NotAllowedError");
      if (window.captureMode === "hold")
        await new Promise((resolve) => { window.releaseCapture = resolve; });
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const paint = canvas.getContext("2d");
      let tick = 0;
      const timer = setInterval(() => {
        paint.fillStyle = tick++ % 2 ? "#b1cbb8" : "#23332a";
        paint.fillRect(0, 0, 640, 360);
      }, 100);
      const stream = canvas.captureStream(10);
      const track = stream.getVideoTracks()[0];
      window.captureTracks.push(track);
      const applyConstraints = track.applyConstraints.bind(track);
      track.applyConstraints = async (constraints) => {
        if (window.captureMode === "constraints") {
          await new Promise((resolve) => { window.releaseConstraints = resolve; });
          window.captureMode = "success";
        }
        return applyConstraints(constraints);
      };
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(timer); stop(); };
      return stream;
    };
  });
  const tab = await context.newPage();
  tab.setDefaultTimeout(20000);
  tab.on("pageerror", (error) => errors.push(error.message));
  return tab;
}

async function checkEntry(tab, title, screenshot) {
  await expect(tab.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await expect(tab.getByRole("link", { name: "Lume, início", exact: true })).toBeVisible();
  await tab.evaluate(() => document.fonts.ready);
  assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const accessibility = await new AxeBuilder({ page: tab })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  assert.deepEqual(accessibility.violations, []);
  await tab.screenshot({ path: `work/screenshots/${screenshot}.png` });
}

async function connected(tab) {
  await tab.waitForURL("**/room/**");
  await tab.getByText("Conectado", { exact: true }).waitFor();
}

try {
  const create = deferred();
  let creates = 0;
  const host = await page();
  await host.route("**/api/rooms", async (route) => {
    creates++;
    await create.promise;
    await route.continue();
  });
  await host.goto(origin + "/new");
  await checkEntry(host, "Criando sua sala", "entry-create-desktop");
  await host.setViewportSize({ width: 390, height: 844 });
  await checkEntry(host, "Criando sua sala", "entry-create-mobile");
  await host.emulateMedia({ reducedMotion: "reduce" });
  assert(await host.locator('[role="status"] [aria-hidden="true"] > span').evaluateAll(
    (bars) => bars.length === 3 && bars.every((bar) => getComputedStyle(bar).animationName === "none"),
  ));
  await host.emulateMedia({ reducedMotion: "no-preference" });
  create.resolve();
  await connected(host);
  assert.equal(creates, 1, "effect replay must not create another room");
  await host.setViewportSize({ width: 1440, height: 1000 });
  const invite = await host.getByRole("textbox", { name: "Link de convite", exact: true }).inputValue();

  const join = deferred();
  let joins = 0;
  const guest = await page({ width: 390, height: 844 });
  await guest.route("**/api/invites/*/join", async (route) => {
    joins++;
    await join.promise;
    await route.continue();
  });
  await guest.goto(invite);
  await checkEntry(guest, "Entrando na sala", "entry-join-mobile");
  await guest.setViewportSize({ width: 320, height: 568 });
  await checkEntry(guest, "Entrando na sala", "entry-join-320");
  join.resolve();
  await connected(guest);
  assert.equal(joins, 1, "entry retries remain explicit");
  console.log("PASS branded entry states, real request lifecycle, responsive layouts, reduced motion and WCAG checks");

  await expect(host.locator("#room-sidebar")).toBeHidden();
  await guest.getByRole("button", { name: "Pedir para apresentar", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "Pedido enviado.", exact: true })).toBeVisible();
  await expect(guest.getByRole("button", { name: "Aguardando autorização", exact: true })).toBeDisabled();
  assert.equal(await guest.evaluate(() => window.captureCalls.length), 0);
  const notice = host.getByRole("region", { name: "Pedido de apresentação", exact: true });
  await expect(notice).toBeVisible();
  await expect(host.locator("#room-sidebar")).toBeHidden();
  await host.screenshot({ path: "work/screenshots/presentation-request-desktop.png" });
  await host.setViewportSize({ width: 390, height: 844 });
  await expect(notice).toBeVisible();
  await host.screenshot({ path: "work/screenshots/presentation-request-mobile.png" });
  await notice.getByRole("button", { name: /^Autorizar apresentação de/ }).click();
  await expect(guest.getByRole("heading", { name: "Sua vez de apresentar.", exact: true })).toBeVisible();
  await expect(notice).toHaveCount(0);
  assert.equal(await guest.evaluate(() => window.captureCalls.length), 0, "approval never opens capture automatically");
  await host.screenshot({ path: "work/screenshots/presentation-reclaim-mobile.png" });
  await guest.screenshot({ path: "work/screenshots/presentation-release-mobile.png" });
  // An approved guest may never open capture. The owner still owns the slot.
  await host.getByRole("button", { name: "Retomar controle", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  await expect(guest.getByRole("button", { name: "Pedir para apresentar", exact: true })).toBeVisible();
  assert.equal(await host.evaluate(() => window.captureCalls.length), 0);
  assert.equal(await guest.evaluate(() => window.captureCalls.length), 0);

  async function approveAgain() {
    await guest.getByRole("button", { name: "Pedir para apresentar", exact: true }).click();
    await notice.getByRole("button", { name: /^Autorizar apresentação de/ }).click();
    await expect(guest.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  }

  await approveAgain();
  await guest.getByRole("button", { name: "Desistir de apresentar", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  assert.equal(await guest.evaluate(() => window.captureCalls.length), 0);
  console.log("PASS owner reclaims an idle grant; guest can give it back without opening capture");

  await approveAgain();
  await guest.evaluate(() => { window.captureMode = "cancel"; });
  await guest.getByRole("button", { name: "Compartilhar tela", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  console.log("PASS cancelling the guest picker releases the approved slot");

  // A picker can outlive its permission. Its late result must never publish.
  await approveAgain();
  await guest.evaluate(() => { window.captureMode = "hold"; });
  await guest.getByRole("button", { name: "Compartilhar tela", exact: true }).click();
  await guest.waitForFunction(() => typeof window.releaseCapture === "function");
  await host.getByRole("button", { name: "Retomar controle", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  await guest.evaluate(() => window.releaseCapture());
  await guest.waitForFunction(() =>
    window.captureTracks.length > 0 && window.captureTracks.every((track) => track.readyState === "ended"),
  );
  await expect(guest.getByRole("button", { name: "Pedir para apresentar", exact: true })).toBeEnabled();
  await expect(guest.getByRole("button", { name: "Parar tela", exact: true })).toHaveCount(0);
  console.log("PASS owner can revoke while the picker is open; late capture is stopped without publishing");

  // Permission must also survive the asynchronous track configuration step.
  await approveAgain();
  await guest.evaluate(() => { window.captureMode = "constraints"; });
  await guest.getByRole("button", { name: "Compartilhar tela", exact: true }).click();
  await guest.waitForFunction(() => typeof window.releaseConstraints === "function");
  await host.getByRole("button", { name: "Retomar controle", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  await guest.evaluate(() => window.releaseConstraints());
  await guest.waitForFunction(() => window.captureTracks.every((track) => track.readyState === "ended"));
  await expect(guest.getByRole("button", { name: "Pedir para apresentar", exact: true })).toBeEnabled();
  console.log("PASS revocation during track configuration also discards the capture");

  await approveAgain();
  await guest.evaluate(() => { window.captureMode = "success"; });
  await guest.getByRole("button", { name: "Compartilhar tela", exact: true }).click();
  await host.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  assert.deepEqual(await guest.evaluate(() => window.captureCalls), [
    { activation: true }, { activation: true }, { activation: true }, { activation: true },
  ]);
  await host.getByRole("button", { name: "Retomar controle", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeVisible();
  await guest.waitForFunction(() => window.captureTracks.every((track) => track.readyState === "ended"));
  assert.equal(await host.evaluate(() => window.captureCalls.length), 0);
  console.log("PASS owner reclaims active capture and the guest's tracks stop; resuming host capture remains an explicit click");

  await host.setViewportSize({ width: 1440, height: 1000 });
  await host.getByRole("button", { name: "Tela cheia", exact: true }).click();
  await host.waitForFunction(() => !!document.fullscreenElement);
  await guest.getByRole("button", { name: "Pedir para apresentar", exact: true }).click();
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: /^Autorizar apresentação de/ }).click();
  await expect(guest.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  assert.equal(await guest.evaluate(() => window.captureCalls.length), 4);
  await host.getByRole("button", { name: "Retomar controle", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  console.log("PASS host receives, approves and reclaims another request in fullscreen");
  host.once("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL(origin + "/");
  assert.deepEqual(errors, []);
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
