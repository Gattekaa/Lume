import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
const origin = process.env.BROWSER_WEB_URL || "http://localhost:3000";
const api = process.env.BROWSER_API_URL || origin + "/api";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const owners = [];
const secret = "PRIVATE_DATABASE_DETAIL_MUST_NOT_BE_RENDERED";
async function create() {
  const response = await fetch(api + "/rooms", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  owners.push(data);
  return data;
}
async function close(owner) {
  const url = new URL(api),
    socket = io(url.origin, {
      path: "/api/realtime/socket.io",
      transports: ["websocket"],
      extraHeaders: { Origin: origin },
      reconnection: false,
      timeout: 3000,
    });
  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    const joined = await socket
      .timeout(3000)
      .emitWithAck("room:join", { roomId: owner.roomId, token: owner.token });
    if (joined.ok) await socket.timeout(3000).emitWithAck("room:leave");
  } finally {
    socket.disconnect();
  }
}
async function audit(page) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    result.violations.map((v) => v.id),
    [],
  );
}
try {
  await fs.mkdir("work/screenshots", { recursive: true });
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({
        viewport,
        colorScheme: "light",
      }),
      page = await context.newPage();
    const response = await page.goto(origin + "/missing-" + randomUUID());
    assert.equal(response.status(), 404);
    await expect(
      page.getByRole("heading", {
        name: "Esta página não está aqui.",
        exact: true,
      }),
    ).toBeVisible();
    await audit(page);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.equal(
      await page.evaluate(
        () => getComputedStyle(document.documentElement).colorScheme,
      ),
      "dark",
    );
    await page.screenshot({
      path: `work/screenshots/not-found-${viewport.width}.png`,
      fullPage: true,
    });
    for (const path of ["/room/not-a-uuid", "/join/invalid"]) {
      await page.goto(origin + path);
      await expect(
        page.getByRole("heading", {
          name: "Esta página não está aqui.",
          exact: true,
        }),
      ).toBeVisible();
    }
    await page
      .getByRole("link", { name: "Voltar ao início", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: /Uma sala.*Só vocês/ }),
    ).toBeVisible();
    await context.close();
  }
  console.log(
    "PASS: real 404 status, malformed routes, recovery links, dark responsive layout and axe",
  );
  const owner = await create();
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    }),
    page = await context.newPage();
  await context.addInitScript(
    (owner) =>
      sessionStorage.setItem(
        `entre:room:${owner.roomId}`,
        JSON.stringify(owner),
      ),
    owner,
  );
  let failing = true,
    attempts = 0;
  await page.route(api + `/rooms/${owner.roomId}/resume`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempts++;
    if (failing)
      return route.fulfill({
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": origin,
        },
        body: JSON.stringify({ error: secret }),
      });
    return route.continue();
  });
  await page.goto(origin + "/room/" + owner.roomId);
  await expect(
    page.getByRole("heading", { name: "Vamos tentar de novo?", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  assert.equal(attempts, 2, "access query has one bounded retry");
  assert.equal(
    (await page.locator("body").innerText()).includes(secret),
    false,
  );
  await audit(page);
  await page.screenshot({
    path: "work/screenshots/error-boundary-mobile.png",
    fullPage: true,
  });
  failing = false;
  await page
    .getByRole("button", { name: "Tentar novamente", exact: true })
    .click();
  await page
    .getByText("Conectado", { exact: true })
    .waitFor({ timeout: 15000 });
  assert.equal(
    attempts,
    3,
    "retry resets the query error and loads the same room",
  );
  await context.close();
  console.log(
    "PASS: actual route error boundary catches HTTP failure, hides internal details and recovers the same room",
  );
  const entry = await browser.newContext(),
    entryPage = await entry.newPage();
  let creations = 0,
    createFails = true;
  await entryPage.route(api + "/rooms", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    creations++;
    return createFails
      ? route.fulfill({
          status: 500,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": origin,
          },
          body: JSON.stringify({ error: secret }),
        })
      : route.continue();
  });
  await entryPage.goto(origin + "/new");
  await expect(
    entryPage.getByRole("heading", {
      name: "Não foi possível entrar.",
      exact: true,
    }),
  ).toBeVisible();
  await entryPage.waitForTimeout(1200);
  assert.equal(
    creations,
    1,
    "room creation mutation is never retried automatically",
  );
  assert.equal(
    (await entryPage.locator("body").innerText()).includes(secret),
    false,
  );
  createFails = false;
  await entryPage
    .getByRole("button", { name: "Tentar novamente", exact: true })
    .click();
  await entryPage.waitForURL("**/room/**");
  await entryPage.getByText("Conectado", { exact: true }).waitFor();
  assert.equal(creations, 2);
  entryPage.once("dialog", (dialog) => dialog.accept());
  await entryPage.getByRole("button", { name: "Sair", exact: true }).click();
  await entryPage.waitForURL(origin + "/");
  await entry.close();
  console.log(
    "PASS: creation error uses an explicit retry, without duplicate mutation or leaked details",
  );
} finally {
  for (const owner of owners) await close(owner).catch(() => {});
  await browser.close();
}
