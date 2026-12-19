/** Guests wait in the room before capture. Delayed React scheduler messages
 * reproduce signaling arriving before effects/room renders, in both UUID roles.
 * Separate Brave/Chrome profiles, synthetic capture only, no receiver clicks.
 */
import { chromium } from "@playwright/test";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
const origin = "http://localhost:3000",
  api = "http://localhost:3000/api";
const browserArgs = ["--autoplay-policy=document-user-activation-required"];
const hostBrowser = await chromium.launch({
  executablePath:
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  headless: true,
  args: browserArgs,
});
const guestBrowser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: browserArgs,
});
const contexts = [],
  errors = [];
let host;
async function post(path, body) {
  const response = await fetch(api + path, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.ok(response.ok);
  return response.json();
}
async function discard(owner) {
  const socket = io(origin, {
    path: "/api/realtime/socket.io",
    extraHeaders: { Origin: origin },
    transports: ["websocket"],
    autoConnect: false,
  });
  try {
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
      socket.connect();
    });
    assert.equal(
      (
        await socket.timeout(3000).emitWithAck("room:join", {
          roomId: owner.roomId,
          token: owner.token,
        })
      ).ok,
      true,
    );
    await socket.timeout(3000).emitWithAck("room:leave");
  } finally {
    socket.disconnect();
  }
}
async function fixture(hostFirst) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const owner = await post("/rooms", {}),
      guest = await post(`/invites/${owner.invite}/join`, {});
    if (owner.participantId < guest.participantId === hostFirst)
      return { owner, guest };
    await discard(owner);
  }
  throw new Error("Unable to prepare both negotiation roles");
}
async function page(browser, join, invite, renderDelay = 0) {
  const context = await browser.newContext();
  contexts.push(context);
  await context.addInitScript(
    ({ join, invite, renderDelay }) => {
      sessionStorage.setItem(`entre:room:${join.roomId}`, JSON.stringify(join));
      if (invite) sessionStorage.setItem(`entre:invite:${join.roomId}`, invite);
      window.renderDelay = renderDelay;
      window.rtcPeers = [];
      window.captureCount = 0;
      window.signals = [];
      const Channel = window.MessageChannel;
      window.MessageChannel = class extends Channel {
        constructor() {
          super();
          const send = this.port2.postMessage.bind(this.port2);
          this.port2.postMessage = (...args) => {
            if (window.renderDelay)
              setTimeout(() => send(...args), window.renderDelay);
            else send(...args);
          };
        }
      };
      const WS = window.WebSocket;
      window.WebSocket = class extends WS {
        constructor(...args) {
          super(...args);
          this.addEventListener("message", (event) => {
            if (typeof event.data !== "string" || !event.data.startsWith("42["))
              return;
            try {
              const [name, value] = JSON.parse(event.data.slice(2));
              if (name === "rtc:signal")
                window.signals.push({
                  type: value.description?.type || "ice",
                  status:
                    document.querySelector("header [role=status]")
                      ?.textContent || "not-rendered",
                  people: /\b(\d+) pessoas?\b/.exec(
                    document.body.innerText,
                  )?.[1],
                });
            } catch {}
          });
        }
      };
      const Native = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Native {
        constructor(...args) {
          super(...args);
          window.rtcPeers.push(this);
        }
        async setRemoteDescription(description) {
          if (
            description?.type === "offer" &&
            description.sdp?.includes("m=video")
          )
            await new Promise((resolve) => setTimeout(resolve, 350));
          return super.setRemoteDescription(description);
        }
      };
      navigator.mediaDevices.getDisplayMedia = async () => {
        window.captureCount++;
        await new Promise((resolve) => setTimeout(resolve, 400));
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 360;
        const ctx = c.getContext("2d");
        let frame = 0;
        const timer = setInterval(() => {
          ctx.fillStyle = frame++ % 2 ? "#95b9a0" : "#203b28";
          ctx.fillRect(0, 0, 640, 360);
        }, 60);
        const stream = c.captureStream(15);
        for (const track of stream.getTracks()) {
          const stop = track.stop.bind(track);
          track.stop = () => {
            clearInterval(timer);
            stop();
          };
        }
        return stream;
      };
    },
    { join, invite, renderDelay },
  );
  const p = await context.newPage();
  p.on("pageerror", (error) => errors.push(error.message));
  await p.goto(`${origin}/room/${join.roomId}`);
  await p.getByText("Conectado", { exact: true }).waitFor();
  return p;
}
async function received(page) {
  await page.waitForFunction(
    () => {
      const v = document.querySelector("video");
      return (
        v?.videoWidth > 0 &&
        !v.paused &&
        v.srcObject?.getVideoTracks().some((t) => t.readyState === "live")
      );
    },
    null,
    { timeout: 12000 },
  );
}
async function connected(page) {
  await page.waitForFunction(
    () => window.rtcPeers.some((pc) => pc.connectionState === "connected"),
    null,
    { timeout: 10000 },
  );
}
async function diagnostics(page) {
  return page.evaluate(() => ({
    signals: window.signals,
    peers: window.rtcPeers.map((pc) => ({
      connection: pc.connectionState,
      signaling: pc.signalingState,
      directions: pc.getTransceivers().map((t) => t.currentDirection),
    })),
    hasVideo: !!document.querySelector("video")?.videoWidth,
  }));
}
try {
  for (const hostFirst of [true, false]) {
    const data = await fixture(hostFirst);
    host = await page(hostBrowser, data.owner, data.owner.invite);
    if (!hostFirst) await host.evaluate(() => (window.renderDelay = 500));
    const guest = await page(
      guestBrowser,
      data.guest,
      undefined,
      hostFirst ? 250 : 0,
    );
    let other;
    try {
      await Promise.all([connected(host), connected(guest)]);
      if (hostFirst)
        assert.ok(
          await guest.evaluate(() =>
            window.signals.some(
              (signal) =>
                signal.type === "offer" && signal.status !== "Conectado",
            ),
          ),
          "fixture delivers SDP before the viewer UI commit",
        );
      else
        assert.ok(
          await host.evaluate(() =>
            window.signals.some(
              (signal) => signal.type === "offer" && signal.people === "1",
            ),
          ),
          "fixture delivers SDP before the presenter membership render",
        );
      const second = await post(`/invites/${data.owner.invite}/join`, {});
      other = await page(guestBrowser, second, undefined, 250);
      await Promise.all(
        [host, guest, other].map((p) =>
          p.waitForFunction(
            () =>
              window.rtcPeers.filter((pc) => pc.connectionState === "connected")
                .length === 2,
            null,
            { timeout: 12000 },
          ),
        ),
      );
      await Promise.all(
        [host, guest, other].map((p) =>
          p.evaluate(() => (window.renderDelay = 0)),
        ),
      );
      await host.waitForTimeout(1200); // Established, initially data-only peers remain idle before capture.
      for (let index = 0; index < 3; index++) {
        await host
          .getByRole("button", { name: "Compartilhar tela", exact: true })
          .click();
        await host
          .getByRole("button", { name: "Parar tela", exact: true })
          .waitFor();
        for (const viewer of [guest, other])
          assert.equal(
            await viewer
              .getByRole("button", {
                name: "Tentar conectar mídia novamente",
                exact: true,
              })
              .count(),
            0,
            "healthy negotiation must not ask the viewer to retry",
          );
        await Promise.all([received(guest), received(other)]);
        assert.equal(
          await guest.evaluate(() => window.captureCount),
          0,
          "viewer never captures or clicks to receive",
        );
        await host
          .getByRole("button", { name: "Parar tela", exact: true })
          .click();
        await Promise.all(
          [guest, other].map((p) =>
            p.waitForFunction(
              () => !document.querySelector("video")?.srcObject,
            ),
          ),
        );
      }
      console.log(
        `PASS ${hostFirst ? "presenter" : "viewer"} initiates SDP: delayed rendering, two guests already waiting, three automatic start/stop cycles, no reload/retry/click on viewer`,
      );
    } catch (error) {
      console.error(
        JSON.stringify({
          role: hostFirst ? "presenter-first" : "viewer-first",
          host: await diagnostics(host),
          guest: await diagnostics(guest),
        }),
      );
      throw error;
    }
    host.once("dialog", (dialog) => dialog.accept());
    await host.getByRole("button", { name: "Sair", exact: true }).click();
    await host.waitForURL(origin + "/");
    await guest.context().close();
    await other.context().close();
    await host.context().close();
    host = undefined;
  }
  assert.deepEqual(errors, []);
} finally {
  if (host && !host.isClosed()) {
    await host.evaluate(() => (window.renderDelay = 0)).catch(() => {});
    host.once("dialog", (dialog) => dialog.accept());
    await host
      .getByRole("button", { name: "Sair", exact: true })
      .click({ timeout: 2000 })
      .catch(() => {});
  }
  await Promise.all(contexts.map((context) => context.close().catch(() => {})));
  await hostBrowser.close();
  await guestBrowser.close();
}
