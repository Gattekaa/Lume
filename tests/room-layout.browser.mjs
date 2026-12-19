import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const contexts = [];
const errors = [];
let host;
await fs.mkdir("work/screenshots", { recursive: true });
async function context(options = {}) {
  const c = await browser.newContext(options);
  contexts.push(c);
  c.setDefaultTimeout(15000);
  return c;
}
async function page(c, url) {
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  await p.waitForURL("**/room/**");
  await p.getByText("Conectado", { exact: true }).waitFor();
  return p;
}
async function noPageScroll(p) {
  await expect
    .poll(() =>
      p.evaluate(() => ({
        x: scrollX,
        y: scrollY,
        w: document.documentElement.scrollWidth,
        h: document.documentElement.scrollHeight,
        vw: innerWidth,
        vh: innerHeight,
      })),
    )
    .toMatchObject({ x: 0, y: 0 });
  assert.equal(
    await p.evaluate(
      () =>
        document.documentElement.scrollHeight <= innerHeight &&
        document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    "room must fit the viewport",
  );
}
async function withinViewport(locator) {
  const p = locator.page(),
    box = await locator.boundingBox();
  const v = await p.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  assert.ok(
    box &&
      box.x >= -1 &&
      box.y >= -1 &&
      box.x + box.width <= v.w + 1 &&
      box.y + box.height <= v.h + 1,
    `popup outside viewport ${JSON.stringify({ box, v })}`,
  );
}
try {
  const hc = await context({ viewport: { width: 1440, height: 800 } });
  await hc.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      const x = c.getContext("2d");
      let frame = 0;
      const timer = setInterval(() => {
        x.fillStyle = "#10252b";
        x.fillRect(0, 0, 1280, 720);
        x.fillStyle = "#b1cbb8";
        x.font = "40px sans-serif";
        x.fillText("entre · " + frame++, 70, 110);
      }, 40);
      const stream = c.captureStream(25);
      const track = stream.getVideoTracks()[0],
        stop = track.stop.bind(track);
      track.stop = () => {
        clearInterval(timer);
        stop();
      };
      return stream;
    };
  });
  host = await page(hc, "http://localhost:3000/new");
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  await expect(host.locator("#room-sidebar")).toBeHidden();
  await host.getByRole("button", { name: "Mostrar chat", exact: true }).click();
  await noPageScroll(host);
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await expect(
    host
      .getByRole("toolbar")
      .getByRole("button", { name: "Parar tela", exact: true }),
  ).toBeVisible();
  await expect(
    host
      .getByRole("toolbar")
      .getByRole("button", { name: "Sair", exact: true }),
  ).toBeVisible();
  const gc = await context({ viewport: { width: 1440, height: 800 } }),
    guest = await page(gc, invite);
  await guest.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  await expect(guest.locator("#room-sidebar")).toBeHidden();
  await guest
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  for (let i = 0; i < 6; i++) {
    await guest
      .getByLabel("Mensagem", { exact: true })
      .fill(
        `Mensagem ${i} · ` +
          "Conversa com texto longo para testar a rolagem interna. ".repeat(8),
      );
    await guest
      .getByRole("button", { name: "Enviar mensagem", exact: true })
      .click();
    await expect(guest.getByLabel("Mensagem", { exact: true })).toHaveValue("");
  }
  await expect
    .poll(() =>
      guest
        .getByRole("log")
        .evaluate((e) => e.scrollHeight > e.clientHeight && e.scrollTop > 0),
    )
    .toBe(true);
  await noPageScroll(guest);
  console.log("PASS desktop viewport and internal chat scrolling");
  const stream = await guest.locator("video").evaluate((v) => v.srcObject.id);
  await guest.getByRole("button", { name: "Tela cheia", exact: true }).click();
  await expect(guest.locator("#room-sidebar")).toHaveAttribute(
    "data-overlay",
    "true",
  );
  await expect(
    guest.getByRole("button", { name: "Conversa", exact: true }),
  ).toBeHidden();
  await expect(
    guest.getByRole("button", { name: "Sair", exact: true }),
  ).toBeVisible();
  const width = await guest
    .getByRole("region", { name: "Palco principal" })
    .evaluate((e) => e.clientWidth);
  assert.equal(width, 1440);
  await guest
    .getByRole("button", { name: "Ocultar chat", exact: true })
    .click();
  assert.equal(
    await guest
      .getByRole("region", { name: "Palco principal" })
      .evaluate((e) => e.clientWidth),
    width,
  );
  await guest
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await guest
    .getByLabel("Mensagem", { exact: true })
    .fill("Chat sobre o vídeo");
  await guest
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await host.getByText("Chat sobre o vídeo", { exact: true }).waitFor();
  await noPageScroll(guest);
  await guest.screenshot({
    path: "work/screenshots/fullscreen-overlay-chat.png",
  });
  // Network delivery can outlast the fullscreen controls' idle timer.
  await guest.getByRole("region", { name: "Palco principal" }).hover();
  await guest
    .getByRole("button", { name: "Sair da tela cheia", exact: true })
    .click();
  for (const size of [
    { width: 1440, height: 540 },
    { width: 1024, height: 600 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 320, height: 568 },
  ]) {
    await guest.setViewportSize(size);
    await noPageScroll(guest);
  }
  await guest.setViewportSize({ width: 1440, height: 800 });
  assert.equal(
    await guest.locator("video").evaluate((v) => v.srcObject.id),
    stream,
    "layout keeps the same received stream",
  );
  console.log("PASS fullscreen overlay and responsive room sizing");
  // iPhone-like API fixture: touch viewport, no element fullscreen or orientation lock.
  const mc = await context({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  await mc.addInitScript(() => {
    Object.defineProperty(document, "fullscreenEnabled", { get: () => false });
    Object.defineProperty(screen.orientation, "lock", { value: undefined });
  });
  const mobile = await page(mc, invite);
  await mobile.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  await expect(mobile.locator("#room-sidebar")).toBeHidden();
  await noPageScroll(mobile);
  await mobile
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await mobile
    .getByLabel("Mensagem", { exact: true })
    .fill("Rascunho do celular");
  await mobile
    .getByRole("button", { name: "Fechar chat", exact: true })
    .click();
  await mobile
    .getByRole("button", { name: "Expandir palco", exact: true })
    .click();
  await expect(mobile.locator("[data-room-surface]")).toHaveAttribute(
    "data-rotated",
    "true",
  );
  assert.deepEqual(
    await mobile
      .locator("[data-room-surface]")
      .evaluate((e) => ({ w: e.clientWidth, h: e.clientHeight })),
    { w: 844, h: 390 },
  );
  await noPageScroll(mobile);
  await mobile
    .getByRole("button", { name: "Mostrar chat", exact: true })
    .click();
  await expect(mobile.getByLabel("Mensagem", { exact: true })).toHaveValue(
    "Rascunho do celular",
  );
  await withinViewport(mobile.locator("#room-sidebar"));
  await mobile
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await host.getByText("Rascunho do celular", { exact: true }).waitFor();
  await mobile.getByRole("button", { name: "Microfone", exact: true }).click();
  await withinViewport(
    mobile.getByRole("dialog", { name: "Microfone", exact: true }),
  );
  await mobile
    .getByRole("combobox", { name: "Dispositivo de entrada", exact: true })
    .click();
  await withinViewport(mobile.getByRole("listbox"));
  await mobile
    .getByRole("option", { name: "Padrão do sistema", exact: true })
    .click();
  await mobile
    .getByRole("button", { name: "Fechar microfone", exact: true })
    .click();
  await mobile
    .getByRole("button", { name: "Configurações do player", exact: true })
    .click();
  await withinViewport(
    mobile.getByRole("dialog", {
      name: "Configurações do player",
      exact: true,
    }),
  );
  await mobile
    .getByRole("combobox", { name: "Resolução", exact: true })
    .click();
  await withinViewport(mobile.getByRole("listbox"));
  await mobile
    .getByRole("option", { name: "720p · Economia", exact: true })
    .click();
  await expect(
    mobile.getByRole("combobox", { name: "Resolução", exact: true }),
  ).toHaveText("720p · Economia");
  await mobile
    .getByRole("button", {
      name: "Fechar configurações do player",
      exact: true,
    })
    .click();
  await mobile.screenshot({
    path: "work/screenshots/iphone-landscape-overlay.png",
  });
  await mobile.setViewportSize({ width: 844, height: 390 });
  await expect(mobile.locator("[data-room-surface]")).toHaveAttribute(
    "data-rotated",
    "false",
  );
  await noPageScroll(mobile);
  await mobile.getByRole("region", { name: "Palco principal" }).tap();
  await mobile
    .getByRole("button", { name: "Sair do modo expandido", exact: true })
    .click();
  await noPageScroll(mobile);
  await mobile.setViewportSize({ width: 390, height: 844 });
  await mobile.screenshot({
    path: "work/screenshots/room-viewport-mobile.png",
  });
  console.log("PASS iPhone-like landscape fallback, chat and menus");
  // Supported mobile path requests landscape after fullscreen and releases its own lock.
  const ac = await context({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await ac.addInitScript(() => {
    window.orientationCalls = [];
    Object.defineProperty(screen.orientation, "lock", {
      value: async (value) => window.orientationCalls.push(value),
    });
    Object.defineProperty(screen.orientation, "unlock", {
      value: () => window.orientationCalls.push("unlock"),
    });
  });
  const android = await page(ac, invite);
  await android
    .getByRole("button", { name: "Tela cheia", exact: true })
    .click();
  await expect
    .poll(() => android.evaluate(() => window.orientationCalls))
    .toEqual(["landscape"]);
  await android
    .getByRole("button", { name: "Sair da tela cheia", exact: true })
    .click();
  await expect
    .poll(() => android.evaluate(() => window.orientationCalls))
    .toEqual(["landscape", "unlock"]);
  await host.getByRole("button", { name: "Parar tela", exact: true }).click();
  await expect(
    host.getByRole("button", { name: "Compartilhar tela", exact: true }),
  ).toBeVisible();
  await noPageScroll(host);
  await guest.screenshot({
    path: "work/screenshots/room-viewport-desktop.png",
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS room without page scroll; actions inside player; overlay chat keeps full video; iPhone-like landscape fallback and menus; native lock/unlock; stream preserved",
  );
} finally {
  if (host && !host.isClosed()) {
    host.once("dialog", (d) => d.accept());
    await host
      .getByRole("button", { name: "Sair", exact: true })
      .click()
      .catch(() => {});
  }
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
}
