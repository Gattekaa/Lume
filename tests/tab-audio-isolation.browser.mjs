import { createServer } from "node:http";
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const sourceTitle = "entre-audio-isolation-source";
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const source = req.url === "/source";
  res.end(
    `<!doctype html><title>${source ? sourceTitle : "entre-audio-isolation-other"}</title><body style="background:#15201b;color:white">Synthetic tone ${source ? 440 : 880} Hz<script>const context=new AudioContext();const oscillator=context.createOscillator();oscillator.frequency.value=${source ? 440 : 880};const gain=context.createGain();gain.gain.value=0;window.toneGain=gain;oscillator.connect(gain).connect(context.destination);oscillator.start();context.resume();window.toneContext=context;</script>`,
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const fixture = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  ignoreDefaultArgs: ["--mute-audio"],
  args: [
    `--auto-select-tab-capture-source-by-title=${sourceTitle}`,
    "--enable-usermedia-screen-capturing",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const contexts = [];
let host;
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });
  contexts.push(context);
  const source = await context.newPage();
  await source.goto(fixture + "/source");
  const other = await context.newPage();
  await other.goto(fixture + "/other");
  await Promise.all(
    [source, other].map((p) =>
      p.waitForFunction(() => window.toneContext.state === "running"),
    ),
  );
  await context.addInitScript(() => {
    window.captureOptions = [];
    const capture = navigator.mediaDevices.getDisplayMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getDisplayMedia = (options) => {
      window.captureOptions.push(options);
      return capture(options);
    };
  });
  host = await context.newPage();
  const errors = [];
  host.on("pageerror", (e) => errors.push(e.message));
  await host.goto("http://localhost:3000/new");
  await host.waitForURL("**/room/**");
  await host.getByText("Conectado", { exact: true }).waitFor();
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  const viewer = await browser.newContext();
  contexts.push(viewer);
  const guest = await viewer.newPage();
  guest.on("pageerror", (e) => errors.push(e.message));
  await guest.goto(invite);
  await guest.waitForURL("**/room/**");
  await guest.getByText("Conectado", { exact: true }).waitFor();
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await host.getByRole("button", { name: "Parar tela", exact: true }).waitFor();
  await guest.waitForFunction(
    () =>
      document.querySelector("video")?.srcObject?.getAudioTracks().length > 0,
    null,
    { timeout: 15000 },
  );
  const options = await host.evaluate(() => window.captureOptions[0]);
  assert.equal(options.systemAudio, "exclude");
  assert.equal(options.windowAudio, "window");
  assert.equal(options.selfBrowserSurface, "exclude");
  assert.equal(options.audio.restrictOwnAudio, true);
  await Promise.all(
    [source, other].map((p) =>
      p.evaluate(() => {
        window.toneGain.gain.value = 0.02;
        setTimeout(() => (window.toneGain.gain.value = 0), 2500);
      }),
    ),
  );
  const levels = await guest.locator("video").evaluate(async (video) => {
    const context = new AudioContext();
    await context.resume();
    const source = context.createMediaStreamSource(video.srcObject),
      analyser = context.createAnalyser();
    analyser.fftSize = 8192;
    source.connect(analyser);
    await new Promise((r) => setTimeout(r, 800));
    const bins = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(bins);
    const peak = (frequency) => {
      const center = Math.round(
        (frequency * analyser.fftSize) / context.sampleRate,
      );
      return Math.max(...bins.slice(center - 2, center + 3));
    };
    const result = { shared440dB: peak(440), other880dB: peak(880) };
    source.disconnect();
    await context.close();
    return result;
  });
  await Promise.all(
    [source, other].map((p) =>
      p.evaluate(() => (window.toneGain.gain.value = 0)),
    ),
  );
  console.log("Received tab audio levels:", levels);
  assert.ok(levels.shared440dB > -90, "shared tab tone must arrive");
  assert.ok(
    levels.other880dB < levels.shared440dB - 30,
    "unshared tab tone must remain excluded",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS native tab capture sends selected-tab audio without mixing a second tab, with system-audio exclusion preferences",
  );
  host.once("dialog", (d) => d.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL("http://localhost:3000/");
} finally {
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
  server.close();
}
