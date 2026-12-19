import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = process.env.BROWSER_WEB_URL || "http://localhost:3000";
const canonicalOrigin = new URL(
  process.env.BROWSER_CANONICAL_URL || "https://trylume.vercel.app",
).origin;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  javaScriptEnabled: false,
  userAgent: "Twitterbot/1.0",
});

function meta(page, name, attribute = "name") {
  return page.locator(`head meta[${attribute}="${name}"]`);
}

function pngSize(buffer) {
  assert.equal(buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

try {
  const page = await context.newPage();
  const mutations = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") mutations.push(request.method());
  });

  let socialImage;
  for (const path of ["/", "/extension"]) {
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 200);
    const canonical = new URL(path, canonicalOrigin).href;

    const canonicalLink = page.locator('head link[rel="canonical"]');
    await expect(canonicalLink).toHaveCount(1);
    assert.equal(new URL(await canonicalLink.getAttribute("href")).href, canonical);
    assert.match(await page.title(), /Lume/);
    await expect(meta(page, "description")).toHaveAttribute("content", /\S+/);
    await expect(meta(page, "robots")).toHaveAttribute(
      "content", "index, follow",
    );
    const socialUrl = await meta(page, "og:url", "property").getAttribute("content");
    assert.equal(new URL(socialUrl).href, canonical);
    for (const [name, value] of [
      ["og:type", "website"],
      ["og:locale", "pt_BR"],
      ["og:site_name", "Lume"],
    ]) {
      await expect(meta(page, name, "property")).toHaveAttribute("content", value);
    }
    await expect(meta(page, "twitter:card")).toHaveAttribute(
      "content", "summary_large_image",
    );
    await expect(meta(page, "og:image", "property")).toHaveCount(1);
    const image = await meta(page, "og:image", "property").getAttribute("content");
    assert.equal(new URL(image).origin, canonicalOrigin);
    await expect(meta(page, "twitter:image")).toHaveAttribute("content", image);
    socialImage = new URL(new URL(image).pathname, origin).href;

    if (path === "/") {
      const structuredData = page.locator('script[type="application/ld+json"]');
      const data = JSON.parse(await structuredData.textContent());
      assert.deepEqual(
        data["@graph"].map((entity) => entity["@type"]),
        ["WebSite", "WebApplication"],
      );
      assert.ok(data["@graph"].every((entity) => entity.url === canonical));
    }

    const appleIcon = await page
      .locator('head link[rel="apple-touch-icon"]')
      .getAttribute("href");
    const appleResponse = await context.request.get(new URL(appleIcon, origin).href);
    assert.equal(appleResponse.status(), 200);
    assert.deepEqual(pngSize(await appleResponse.body()), {
      width: 180, height: 180,
    });
  }

  const imageResponse = await context.request.get(socialImage);
  assert.equal(imageResponse.status(), 200);
  assert.deepEqual(pngSize(await imageResponse.body()), { width: 1200, height: 630 });

  for (const path of ["/new", "/join/" + "s".repeat(43), "/room/" + randomUUID()]) {
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 200);
    assert.match(response.headers()["x-robots-tag"], /noindex/);
    await expect(meta(page, "robots")).toHaveAttribute(
      "content", "noindex, nofollow",
    );
    await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0);
    await expect(meta(page, "og:url", "property")).toHaveCount(0);
    await expect(meta(page, "og:image", "property")).toHaveAttribute(
      "content", /opengraph-image/,
    );
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  }
  assert.deepEqual(mutations, [], "Crawlers must not create rooms or join them");

  const robotsResponse = await context.request.get(origin + "/robots.txt");
  assert.equal(robotsResponse.status(), 200);
  const robots = await robotsResponse.text();
  assert.match(robots, /Allow: \/\s/);
  assert.match(robots, /Disallow: \/api\//);
  assert.ok(robots.includes(`Sitemap: ${canonicalOrigin}/sitemap.xml`));
  assert.doesNotMatch(robots, /Disallow: \/(?:join|room|new)/);

  const sitemapResponse = await context.request.get(origin + "/sitemap.xml");
  assert.equal(sitemapResponse.status(), 200);
  const sitemap = await sitemapResponse.text();
  const urls = Array.from(
    sitemap.matchAll(/<loc>(.*?)<\/loc>/g), (match) => match[1],
  );
  assert.deepEqual(urls, [`${canonicalOrigin}/`, `${canonicalOrigin}/extension`]);

  const manifestResponse = await context.request.get(
    origin + "/manifest.webmanifest",
  );
  assert.equal(manifestResponse.status(), 200);
  const manifest = await manifestResponse.json();
  assert.equal(manifest.name, "Lume");
  for (const icon of manifest.icons) {
    const response = await context.request.get(new URL(icon.src, origin).href);
    assert.equal(response.status(), 200);
    const size = Number(icon.sizes.split("x")[0]);
    assert.deepEqual(pngSize(await response.body()), { width: size, height: size });
  }
  assert.equal((await context.request.get(origin + "/favicon.ico")).status(), 200);

  console.log(
    "PASS crawler-visible canonical/OG/Twitter/JSON-LD; private noindex without " +
      "bot mutations; real social image, sitemap, robots, manifest and app icons",
  );
} finally {
  await context.close();
  await browser.close();
}
