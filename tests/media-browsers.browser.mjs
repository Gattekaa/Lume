/** Regression: real Brave and Chrome processes, synthetic capture only. No personal profiles/content. */
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const args = [
  "--use-fake-ui-for-media-stream",
  "--use-fake-device-for-media-stream",
  "--autoplay-policy=no-user-gesture-required",
];
const hostBrowser = await chromium.launch({
  executablePath:
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  headless: true,
  args,
});
const guestBrowser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args,
});
const contexts = [];
await fs.mkdir("work", { recursive: true });
async function page(browser, role) {
  const context = await browser.newContext({ permissions: ["microphone"] });
  contexts.push(context);
  await context.addInitScript(() => {
    window.rtcPeers = [];
    window.rtcFailures = [];
    window.rtcTrace = [];
    window.captureAudio = false;
    window.captureCount = 0;
    const Native = RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args);
        window.rtcPeers.push(this);
      }
      async setLocalDescription(...args) {
        return this.record("setLocalDescription", args, () =>
          super.setLocalDescription(...args),
        );
      }
      async setRemoteDescription(...args) {
        return this.record("setRemoteDescription", args, () =>
          super.setRemoteDescription(...args),
        );
      }
      async addIceCandidate(...args) {
        return this.record("addIceCandidate", args, () =>
          super.addIceCandidate(...args),
        );
      }
      async record(method, args, fn) {
        const state = this.signalingState,
          type = args[0]?.type;
        try {
          const r = await fn();
          window.rtcTrace.push({
            method,
            state,
            type,
            result: this.signalingState,
            m: (this.localDescription?.sdp || "")
              .split("\r\n")
              .filter((l) => l.startsWith("m="))
              .map((l) => l.split(" ")[0]),
          });
          return r;
        } catch (e) {
          window.rtcFailures.push({
            method,
            state,
            type,
            name: e.name,
            message: e.message,
          });
          throw e;
        }
      }
    };
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 360;
      const ctx = c.getContext("2d");
      let n = 0;
      const timer = setInterval(() => {
        ctx.fillStyle = n++ % 2 ? "#98b9a2" : "#223329";
        ctx.fillRect(0, 0, 640, 360);
      }, 60);
      const s = c.captureStream(15);
      window.captureCount++;
      if (window.captureAudio) {
        const a = new AudioContext();
        const o = a.createOscillator();
        const d = a.createMediaStreamDestination();
        o.connect(d);
        o.start();
        s.addTrack(d.stream.getAudioTracks()[0]);
        s.getTracks().forEach((t) => {
          const stop = t.stop.bind(t);
          t.stop = () => {
            stop();
            clearInterval(timer);
            void a.close().catch(() => {});
          };
        });
      }
      return s;
    };
  });
  const p = await context.newPage();
  p.on("pageerror", (e) => console.log(role + " uncaught: " + e.message));
  return p;
}
async function share(host, audio) {
  await host.evaluate((a) => (window.captureAudio = a), audio);
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await host.getByRole("button", { name: "Parar tela", exact: true }).waitFor();
}
async function received(guest) {
  await guest.waitForFunction(
    () =>
      [...document.querySelectorAll("video")].some(
        (v) =>
          v.srcObject?.getVideoTracks().some((t) => t.readyState === "live") &&
          v.videoWidth > 0,
      ),
    null,
    { timeout: 15000 },
  );
}
let host, guest;
try {
  host = await page(hostBrowser, "brave");
  await host.goto("http://localhost:3000/new");
  await host.waitForURL("**/room/**");
  await host.getByText("Conectado", { exact: true }).waitFor();
  await share(host, true);
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  guest = await page(guestBrowser, "chrome");
  await guest.goto(invite);
  await guest.waitForURL("**/room/**");
  await guest.getByText("Conectado", { exact: true }).waitFor();
  const hostId = await host.evaluate(
    () =>
      JSON.parse(
        sessionStorage.getItem(
          `entre:room:${location.pathname.split("/").pop()}`,
        ),
      ).participantId,
  );
  const guestId = await guest.evaluate(
    () =>
      JSON.parse(
        sessionStorage.getItem(
          `entre:room:${location.pathname.split("/").pop()}`,
        ),
      ).participantId,
  );
  console.log("Initial offerer: " + (hostId < guestId ? "Brave" : "Chrome"));
  await received(guest);
  console.log("PASS Brave screen+capture audio before Chrome guest joins");
  for (let i = 0; i < 6; i++) {
    await host.getByRole("button", { name: "Parar tela", exact: true }).click();
    await guest.waitForFunction(
      () => ![...document.querySelectorAll("video")].some((v) => v.srcObject),
    );
    await share(host, i % 2 === 0);
    await received(guest);
    if (i === 1) {
      await Promise.all(
        [host, guest].map(async (p) => {
          await p
            .getByRole("button", { name: "Microfone", exact: true })
            .click();
          await p
            .getByRole("button", { name: "Ligar microfone", exact: true })
            .click();
          await p
            .getByRole("button", { name: "Fechar microfone", exact: true })
            .click();
        }),
      );
    }
    console.log("PASS capture restart " + i);
  }
  for (const [role, p] of [
    ["chrome", guest],
    ["brave", host],
  ]) {
    await p
      .getByRole("button", { name: "Configurações da sala", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Reconectar mídia", exact: true })
      .click();
    await p.getByRole("button", { name: "Fechar", exact: true }).click();
    await p.waitForFunction(
      () => window.rtcPeers.at(-1)?.connectionState === "connected",
      null,
      { timeout: 15000 },
    );
    await received(guest);
    console.log("PASS manual retry from " + role);
  }
  for (const p of [host, guest])
    assert.equal(
      await p.evaluate(
        () =>
          window.rtcFailures.filter((f) => f.method !== "addIceCandidate")
            .length,
      ),
      0,
      "no native SDP operation may fail",
    );
  for (const p of [host, guest])
    assert.equal(
      await p
        .getByText(
          "A negociação de mídia falhou. Tente novamente; o chat continua disponível.",
          { exact: true },
        )
        .count(),
      0,
      "no negotiation failure notice",
    );
  for (const p of [host, guest])
    assert.ok(
      await p.evaluate(() =>
        window.rtcPeers.every((pc) => pc.getTransceivers().length <= 3),
      ),
      "media sections must remain bounded across source changes",
    );
  console.log(
    "PASS Brave/Chrome late join, capture audio/video changes, simultaneous microphones and bounded media sections",
  );
} finally {
  const report = {};
  for (const [role, p] of [
    ["brave", host],
    ["chrome", guest],
  ])
    if (p && !p.isClosed())
      report[role] = await p
        .evaluate(() => ({
          failures: window.rtcFailures,
          trace: window.rtcTrace.slice(-60),
          videos: [...document.querySelectorAll("video")].map((v) => ({
            width: v.videoWidth,
            tracks: v.srcObject?.getTracks().map((t) => ({
              kind: t.kind,
              muted: t.muted,
              state: t.readyState,
            })),
          })),
          peers: window.rtcPeers.map((p) => ({
            connection: p.connectionState,
            signaling: p.signalingState,
          })),
        }))
        .catch(() => null);
  await fs.writeFile(
    "work/media-browsers-report.json",
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify(
      Object.fromEntries(
        Object.entries(report).map(([k, v]) => [k, v?.failures]),
      ),
      null,
      2,
    ),
  );
  if (host && !host.isClosed()) {
    host.once("dialog", (d) => d.accept());
    await host
      .getByRole("button", { name: "Sair", exact: true })
      .click({ timeout: 2000 })
      .catch(() => {});
  }
  await Promise.all([hostBrowser.close(), guestBrowser.close()]);
}
