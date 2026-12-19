import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const origin = process.env.BROWSER_WEB_URL;
assert.ok(origin, "Set BROWSER_WEB_URL to a Next development server.");
const expectRootWarning = process.env.EXPECT_ROOT_HYDRATION_WARNING === "1";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const hydration = (text) =>
  /hydrat|didn.t match|server rendered HTML/i.test(text);
try {
  for (const mutation of ["clean", "root-attribute", "descendant-text"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const consoleErrors = [],
      pageErrors = [];
    let joins = 0;
    page.on("console", (message) => {
      if (message.type() === "error" && hydration(message.text()))
        consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => {
      if (hydration(error.message)) pageErrors.push(error.message);
    });
    await page.route(
      (url) =>
        url.origin === origin &&
        url.pathname === "/api/invites/hydration-fixture/join",
      async (route) => {
        joins++;
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            error: "Convite inválido da fixture de hidratação.",
          }),
        });
      },
    );
    const response = await page.request.get(origin + "/join/hydration-fixture");
    const html = await response.text();
    const root = html.match(/<html[^>]*>/)?.[0];
    assert.ok(
      root && !root.includes("__gcrremoteframetoken"),
      "server must not generate the browser token",
    );
    if (mutation !== "clean")
      await page.addInitScript((mutation) => {
        const observer = new MutationObserver(apply);
        function apply() {
          if (mutation === "root-attribute" && document.documentElement) {
            document.documentElement.setAttribute(
              "__gcrremoteframetoken",
              "external-fixture-token",
            );
            observer.disconnect();
            return;
          }
          if (mutation === "descendant-text") {
            const status = document.querySelector('main p[role="status"]');
            if (status?.textContent?.includes("Entrando na sala")) {
              status.textContent = "Texto externo antes da hidratação";
              observer.disconnect();
            }
          }
        }
        observer.observe(document, { childList: true, subtree: true });
        apply();
      }, mutation);
    await page.goto(origin + "/join/hydration-fixture");
    if (mutation === "descendant-text") {
      await expect
        .poll(() => consoleErrors.length + pageErrors.length, {
          timeout: 15000,
        })
        .toBeGreaterThan(0);
      console.log(
        "PASS descendant text mismatch still reports hydration failure",
      );
    } else {
      await expect(
        page.getByRole("heading", {
          name: "Não foi possível entrar.",
          exact: true,
        }),
      ).toBeVisible({ timeout: 20000 });
      await page
        .getByRole("button", { name: "Tentar novamente", exact: true })
        .click();
      await expect.poll(() => joins).toBe(2);
      const warningCount = consoleErrors.length + pageErrors.length;
      if (mutation === "root-attribute" && expectRootWarning) {
        assert.ok(
          warningCount > 0,
          "baseline must reproduce the external-attribute warning",
        );
        console.log("PASS baseline reproduced external root-attribute warning");
      } else {
        assert.equal(
          warningCount,
          0,
          `${mutation} must hydrate without warning`,
        );
        console.log(
          `PASS ${mutation}: hydrated invite and retry handlers without warning`,
        );
      }
      if (mutation === "root-attribute")
        assert.equal(
          await page.locator("html").getAttribute("__gcrremoteframetoken"),
          "external-fixture-token",
          "browser-owned attribute stays intact",
        );
    }
    await context.close();
  }
} finally {
  await browser.close();
}
