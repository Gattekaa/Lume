/** Real local Chrome/WebRTC smoke test. Requires the application on :3000 and PostgreSQL.
 * node tests/media.browser.mjs
 * Uses fake devices and an in-browser capture fixture; does not claim cross-network support.
 */
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const origin = process.env.BROWSER_WEB_URL || "http://localhost:3000";
const backend = process.env.BROWSER_API_URL || origin + "/api";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
    "--allow-http-screen-capture",
    "--auto-select-desktop-capture-source=Entire screen",
  ],
});
const contexts = [];
const errors = [];
const signalingBlocked = new Set();
const delayedIntroductions = new Set();
async function post(path, body) {
  const response = await fetch(backend + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert(response.ok, JSON.stringify(data));
  return data;
}
async function enter(join, invite) {
  const context = await browser.newContext({ permissions: ["microphone"] });
  contexts.push(context);
  await context.addInitScript(
    ({ join, invite }) => {
      sessionStorage.setItem(`entre:room:${join.roomId}`, JSON.stringify(join));
      if (invite) sessionStorage.setItem(`entre:invite:${join.roomId}`, invite);
      // Keep diagnostics out of application code. All peer objects are native Chrome RTCPeerConnections.
      window.__mediaPeers = [];
      window.__localTracks = [];
      window.__signalingSockets = [];
      window.__screenReports = [];
      const NativeWebSocket = window.WebSocket;
      window.WebSocket = class extends NativeWebSocket {
        constructor(...args) {
          super(...args);
          if (String(args[0]).includes("/socket.io"))
            window.__signalingSockets.push(this);
        }
        send(data) {
          if (typeof data === "string" && /^42[0-9]*\[/.test(data)) {
            try {
              const packet = JSON.parse(data.slice(data.indexOf("[")));
              if (packet[0] === "screen:status")
                window.__screenReports.push(packet[1].active);
            } catch {}
          }
          return super.send(data);
        }
      };
      const Native = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Native {
        constructor(...args) {
          super(...args);
          window.__mediaPeers.push(this);
        }
      };
      const getUserMedia = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = async (...args) => {
        const stream = await getUserMedia(...args);
        window.__localTracks.push(...stream.getTracks());
        return stream;
      };
      // Headless desktop selectors vary across OS. Use a real canvas MediaStreamTrack fixture
      // while keeping every negotiation and RTP transport native. This is not native-picker validation.
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 360;
        const ctx = canvas.getContext("2d");
        let tick = 0;
        const timer = setInterval(() => {
          ctx.fillStyle = tick++ % 2 ? "#90ee00" : "#263b10";
          ctx.fillRect(0, 0, 640, 360);
        }, 50);
        const stream = canvas.captureStream(10);
        window.__localTracks.push(...stream.getTracks());
        stream
          .getVideoTracks()[0]
          .addEventListener("ended", () => clearInterval(timer));
        return stream;
      };
    },
    { join, invite },
  );
  const page = await context.newPage();
  await page.routeWebSocket(/\/socket\.io/, (route) => {
    if (signalingBlocked.has(page))
      void route.close({ code: 1013, reason: "Signaling outage fixture" });
    else {
      const server = route.connectToServer();
      server.onMessage((message) => {
        let introduction = false;
        if (typeof message === "string" && message.startsWith("42[")) {
          const [event, payload] = JSON.parse(message.slice(2));
          introduction = event === "rtc:signal" && payload.connectionId &&
            !payload.description && !payload.candidate && !payload.replyTo;
        }
        if (introduction && delayedIntroductions.has(page))
          setTimeout(() => route.send(message), 2000);
        else route.send(message);
      });
    }
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${origin}/room/${join.roomId}`);
  await page.getByRole("button", { name: "Mostrar chat", exact: true }).click();
  await page
    .getByLabel("Mensagem", { exact: true })
    .waitFor({ timeout: 30000 });
  await page.waitForFunction(
    () =>
      document.querySelector("#chat-text") &&
      !document.querySelector("#chat-text").disabled,
  );
  return page;
}
async function microphone(page, label) {
  await page.getByRole("button", { name: "Microfone", exact: true }).click();
  await page.getByRole("button", { name: label, exact: true }).click();
  await page
    .getByRole("button", { name: "Fechar microfone", exact: true })
    .click();
}
async function waitConnected(page) {
  await page.waitForFunction(
    () => window.__mediaPeers.some((pc) => pc.connectionState === "connected"),
    null,
    { timeout: 30000 },
  );
}
async function waitRemoteAudio(page) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("audio")].some((a) =>
        a.srcObject?.getAudioTracks().some((t) => t.readyState === "live"),
      ),
    null,
    { timeout: 15000 },
  );
}
let owner;
try {
  owner = await post("/rooms", {
    title: "Teste local de mídia",
    name: "Host mídia",
  });
  const guest = await post(`/invites/${owner.invite}/join`, {
    name: "Convidado mídia",
  });
  const hostPage = await enter(owner, owner.invite);
  const guestPage = await enter(guest);
  await Promise.all([waitConnected(hostPage), waitConnected(guestPage)]);
  console.log(
    "PASS: native peer connections connected in two isolated Chrome contexts",
  );
  await microphone(hostPage, "Ligar microfone");
  await waitRemoteAudio(guestPage);
  await microphone(guestPage, "Ligar microfone");
  await waitRemoteAudio(hostPage);
  console.log(
    "PASS: bidirectional fake microphone tracks received through WebRTC",
  );
  await microphone(hostPage, "Mutar");
  await hostPage.waitForFunction(() =>
    window.__localTracks
      .filter((t) => t.kind === "audio")
      .every((t) => t.readyState === "ended"),
  );
  console.log("PASS: mute releases microphone track");
  await hostPage
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await guestPage.waitForFunction(
    () =>
      [...document.querySelectorAll("video")].some((v) =>
        v.srcObject?.getVideoTracks().some((t) => t.readyState === "live"),
      ),
    null,
    { timeout: 15000 },
  );
  let inbound = 0;
  await expect
    .poll(
      async () => {
        inbound = await guestPage.evaluate(async () => {
          let bytes = 0;
          for (const pc of window.__mediaPeers) {
            const stats = await pc.getStats();
            stats.forEach((s) => {
              if (s.type === "inbound-rtp" && s.kind === "video")
                bytes += s.bytesReceived || 0;
            });
          }
          return bytes;
        });
        return inbound;
      },
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  assert(inbound > 0, "native RTP must deliver actual video bytes");
  await hostPage.waitForFunction(() => window.__screenReports.includes(true));
  const captures = await hostPage.evaluate(() =>
    window.__localTracks.filter((t) => t.kind === "video").map((t) => t.id),
  );
  const microphones = await guestPage.evaluate(() =>
    window.__localTracks
      .filter((t) => t.kind === "audio" && t.readyState === "live")
      .map((t) => t.id),
  );
  async function startContinuityMonitor() {
    await guestPage.evaluate(() => {
      const video = document.querySelector("video");
      const stream = video.srcObject;
      const peers = [...window.__mediaPeers];
      let previousFrames = video.getVideoPlaybackQuality().totalVideoFrames;
      let lastFrameAt = performance.now();
      window.__continuity = { interruptions: [], samples: 0, maxFrameGap: 0 };
      window.__continuityTimer = setInterval(() => {
        const result = window.__continuity;
        result.samples++;
        if (
          document.querySelector("video") !== video ||
          video.srcObject !== stream
        )
          result.interruptions.push("player or stream replaced");
        if (video.paused || !stream.active)
          result.interruptions.push("playback stopped");
        if (peers.some((peer) => peer.connectionState !== "connected"))
          result.interruptions.push("peer disconnected");
        const frames = video.getVideoPlaybackQuality().totalVideoFrames;
        const now = performance.now();
        result.maxFrameGap = Math.max(result.maxFrameGap, now - lastFrameAt);
        if (frames > previousFrames) lastFrameAt = now;
        previousFrames = frames;
      }, 100);
    });
  }
  for (const affected of [hostPage, guestPage]) {
    const counts = await Promise.all(
      [hostPage, guestPage].map((page) =>
        page.evaluate(() => window.__mediaPeers.length),
      ),
    );
    await startContinuityMonitor();
    signalingBlocked.add(affected);
    const oldCount = await affected.evaluate(() => {
      const count = window.__signalingSockets.length;
      window.__signalingSockets.at(-1).close(4000, "Function rotation fixture");
      return count;
    });
    // Keep signaling unavailable while checking actual decoded video frames.
    await new Promise((resolve) => setTimeout(resolve, 4000));
    signalingBlocked.delete(affected);
    await affected.waitForFunction(
      (count) =>
        window.__signalingSockets.length > count &&
        window.__signalingSockets.at(-1).readyState === WebSocket.OPEN,
      oldCount,
      { timeout: 20000 },
    );
    await affected.getByText("Conectado", { exact: true }).waitFor();
    const continuity = await guestPage.evaluate(() => {
      clearInterval(window.__continuityTimer);
      return window.__continuity;
    });
    assert.deepEqual(
      continuity.interruptions, [], "video must play throughout rotation",
    );
    assert(continuity.samples >= 30, "monitor covers the signaling outage");
    assert(continuity.maxFrameGap < 1500, JSON.stringify(continuity));
    for (const [index, page] of [hostPage, guestPage].entries()) {
      assert.equal(
        await page.evaluate(() => window.__mediaPeers.length), counts[index],
        "signaling rotation must keep the same native peer connections",
      );
    }
    assert.deepEqual(
      await hostPage.evaluate(() =>
        window.__localTracks.filter((t) => t.kind === "video").map((t) => t.id),
      ), captures, "transport reconnect must not recapture",
    );
    assert.deepEqual(
      await guestPage.evaluate(() =>
        window.__localTracks
          .filter((t) => t.kind === "audio" && t.readyState === "live")
          .map((t) => t.id),
      ), microphones, "transport reconnect must preserve microphone",
    );
    const text = "Chat após rotação " + counts.join("-") + Date.now();
    await affected.getByLabel("Mensagem", { exact: true }).fill(text);
    await affected
      .getByRole("button", { name: "Enviar mensagem", exact: true }).click();
    const other = affected === hostPage ? guestPage : hostPage;
    await expect(other.getByRole("log")).toContainText(text);
  }
  console.log(
    "PASS: host/viewer socket rotations preserve peers, player, stream and decoded frames; chat resumes",
  );

  delayedIntroductions.add(hostPage);
  await guestPage.reload();
  await waitConnected(guestPage);
  await guestPage.waitForFunction(() => {
    const video = document.querySelector("video");
    return video?.videoWidth > 0 &&
      video.getVideoPlaybackQuality().totalVideoFrames > 5;
  });
  delayedIntroductions.delete(hostPage);
  console.log(
    "PASS: a full page reload restores video even with a delayed media introduction",
  );
  await hostPage
    .getByRole("button", { name: "Parar tela", exact: true })
    .click();
  await hostPage.waitForFunction(() =>
    window.__localTracks
      .filter((t) => t.kind === "video")
      .every((t) => t.readyState === "ended"),
  );
  await guestPage.waitForFunction(
    () =>
      ![...document.querySelectorAll("video")].some((v) =>
        v.srcObject?.getVideoTracks().some((t) => t.readyState === "live"),
      ),
  );
  await hostPage.waitForFunction(() => window.__screenReports.at(-1) === false);
  console.log(
    "PASS: captured canvas travels as RTP, reports aggregate capture activity and stops/releases on command",
  );
  await hostPage
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await guestPage.waitForFunction(() =>
    [...document.querySelectorAll("video")].some((v) =>
      v.srcObject?.getVideoTracks().some((t) => t.readyState === "live"),
    ),
  );
  console.log("PASS: screen capture can restart after stopping");
  await hostPage.evaluate(() => {
    const track = window.__localTracks
      .filter((t) => t.kind === "video" && t.readyState === "live")
      .at(-1);
    track.stop();
    track.dispatchEvent(new Event("ended"));
  });
  await hostPage
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .waitFor();
  await guestPage.waitForFunction(
    () =>
      ![...document.querySelectorAll("video")].some((v) =>
        v.srcObject?.getVideoTracks().some((t) => t.readyState === "live"),
      ),
  );
  console.log(
    "PASS: browser-ended handler clears presentation and remote stage",
  );
  await guestPage.getByRole("button", { name: "Sair", exact: true }).click();
  await guestPage.waitForURL(origin + "/");
  await guestPage.waitForFunction(() =>
    window.__localTracks.every((t) => t.readyState === "ended"),
  );
  hostPage.once("dialog", (dialog) => dialog.accept());
  await hostPage.getByRole("button", { name: "Sair", exact: true }).click();
  await hostPage.waitForURL(origin + "/");
  await hostPage.waitForFunction(() =>
    window.__localTracks.every((t) => t.readyState === "ended"),
  );
  await hostPage.waitForFunction(() =>
    window.__mediaPeers.every((pc) => pc.connectionState === "closed"),
  );
  assert.deepEqual(errors, [], "browser should have no uncaught exceptions");
  console.log("PASS: leaving closes peer connection; no browser exceptions");
  console.log(
    "LIMITS: localhost only, fake microphone and canvas capture. Native picker, capture audio, real devices, NAT/firewall and upload with larger groups remain unverified.",
  );
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
