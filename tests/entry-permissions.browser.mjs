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
    navigator.mediaDevices.getDisplayMedia = async () => {
      window.captureCalls.push({ activation: navigator.userActivation.isActive });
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
  await guest.getByRole("button", { name: "Compartilhar tela", exact: true }).click();
  await host.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  assert.deepEqual(await guest.evaluate(() => window.captureCalls), [{ activation: true }]);
  await guest.getByRole("button", { name: "Parar tela", exact: true }).click();
  await expect(host.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeVisible();
  console.log("PASS request confirmation and direct host approval without opening chat; native capture still requires the guest's click");

  await host.setViewportSize({ width: 1440, height: 1000 });
  await host.getByRole("button", { name: "Tela cheia", exact: true }).click();
  await host.waitForFunction(() => !!document.fullscreenElement);
  await guest.getByRole("button", { name: "Pedir para apresentar", exact: true }).click();
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: /^Autorizar apresentação de/ }).click();
  await expect(guest.getByRole("button", { name: "Compartilhar tela", exact: true })).toBeEnabled();
  assert.equal(await guest.evaluate(() => window.captureCalls.length), 1);
  console.log("PASS host receives and approves another request in fullscreen");
  host.once("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL(origin + "/");
  assert.deepEqual(errors, []);
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
