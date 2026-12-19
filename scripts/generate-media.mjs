// Original local test clip. No provider media or network access.
import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  const bytes = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 720;
    const ctx = c.getContext("2d");
    const stream = c.captureStream(24);
    const chunks = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp9",
      videoBitsPerSecond: 600000,
    });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const ended = new Promise((r) => (recorder.onstop = r));
    recorder.start();
    const begin = performance.now();
    await new Promise((resolve) => {
      function frame(now) {
        const t = (now - begin) / 1000;
        ctx.fillStyle = "#0e1114";
        ctx.fillRect(0, 0, 1280, 720);
        for (let row = 0; row < 48; row++) {
          const depth = row / 48;
          ctx.beginPath();
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = `rgba(177,203,184,${0.12 + depth * 0.58})`;
          for (let x = 0; x <= 1280; x += 6) {
            const nx = x / 1280;
            const envelope = Math.sin(nx * Math.PI) ** 1.6;
            const wave =
              Math.sin(nx * 9 + depth * 6 - t * 0.35) *
              Math.cos(nx * 4 - depth * 5 + t * 0.13);
            const y =
              170 +
              depth * 395 -
              wave * 95 * envelope -
              Math.sin(nx * 5 + depth * 3 + t * 0.2) * 55 * envelope;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.fillStyle = "#a0a9b1";
        ctx.font = "18px monospace";
        ctx.fillText(t.toFixed(1).padStart(4, "0") + " s", 40, 680);
        if (t < 18) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
    recorder.stop();
    await ended;
    stream.getTracks().forEach((t) => t.stop());
    return Array.from(
      new Uint8Array(
        await new Blob(chunks, { type: "video/webm" }).arrayBuffer(),
      ),
    );
  });
  await writeFile(
    new URL("../public/test-pattern.webm", import.meta.url),
    Buffer.from(bytes),
  );
  const shot = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  await shot.setContent(
    '<video muted style="width:1280px;height:720px;display:block"></video><style>body{margin:0}</style>',
  );
  await shot.locator("video").evaluate(async (v, b) => {
    v.src = URL.createObjectURL(
      new Blob([new Uint8Array(b)], { type: "video/webm" }),
    );
    await new Promise((r) => (v.onloadeddata = r));
    v.currentTime = 3;
    await new Promise((r) => (v.onseeked = r));
  }, bytes);
  await shot.screenshot({
    path: new URL("../public/test-pattern-poster.jpg", import.meta.url)
      .pathname,
    type: "jpeg",
    quality: 90,
  });
  console.log("Original 18s HTML5 test clip generated.");
} finally {
  await browser.close();
}
