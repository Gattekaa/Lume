/** Native Chrome PiP on a received WebRTC stream. Safari and denial cases are explicit API fixtures. */
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

const origin = process.env.BROWSER_WEB_URL || "http://localhost:3000";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const contexts = [];
const errors = [];
const pages = [];
const pip = (page) => page.getByRole("button", { name: "Picture-in-Picture", exact: true });
const exit = (page) => page.getByRole("button", { name: "Sair do Picture-in-Picture", exact: true });

async function post(path, body = {}) {
  const response = await fetch(origin + "/api" + path, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  assert(response.ok, await response.clone().text());
  return response.json();
}

async function enter(member) {
  const context = await browser.newContext();
  contexts.push(context);
  await context.addInitScript((member) => {
    sessionStorage.setItem(`entre:room:${member.roomId}`, JSON.stringify(member));
    window.pipPeers = [];
    window.pipSockets = [];
    const NativePeer = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends NativePeer {
      constructor(...args) {
        super(...args);
        window.pipPeers.push(this);
      }
    };
    const NativeSocket = window.WebSocket;
    window.WebSocket = class extends NativeSocket {
      constructor(...args) {
        super(...args);
        if (String(args[0]).includes("/socket.io")) window.pipSockets.push(this);
      }
    };
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const paint = canvas.getContext("2d");
      let tick = 0;
      const timer = setInterval(() => {
        paint.fillStyle = tick++ % 2 ? "#9ab5a5" : "#15231c";
        paint.fillRect(0, 0, 640, 360);
      }, 100);
      const stream = canvas.captureStream(10);
      const track = stream.getVideoTracks()[0];
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(timer); stop(); };
      return stream;
    };
  }, member);
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/room/${member.roomId}`);
  await page.getByText("Conectado", { exact: true }).waitFor();
  return page;
}

try {
  const owner = await post("/rooms");
  const guest = await post(`/invites/${owner.invite}/join`);
  const host = await enter(owner);
  const viewer = await enter(guest);
  await expect(pip(viewer)).toHaveCount(0);
  await host.getByRole("button", { name: "Compartilhar tela", exact: true }).click();
  await viewer.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  await expect(pip(viewer)).toBeEnabled();
  await viewer.evaluate(() => {
    window.pipVideo = document.querySelector("video");
    window.pipStream = window.pipVideo.srcObject;
    window.pipFrames = window.pipVideo.getVideoPlaybackQuality().totalVideoFrames;
  });
  await pip(viewer).click();
  await viewer.waitForFunction(() => document.pictureInPictureElement === window.pipVideo);
  await expect(exit(viewer)).toHaveAttribute("aria-pressed", "true");
  await viewer.waitForFunction(() =>
    window.pipVideo.getVideoPlaybackQuality().totalVideoFrames > window.pipFrames + 2,
  );
  assert(await viewer.evaluate(() =>
    document.querySelector("video") === window.pipVideo &&
    window.pipVideo.srcObject === window.pipStream && !window.pipVideo.paused,
  ));
  const background = await viewer.context().newPage();
  await background.goto("about:blank");
  await background.bringToFront();
  const sockets = await viewer.evaluate(() => {
    const count = window.pipSockets.length;
    window.pipSockets.at(-1).close(4000, "Signaling-only rotation fixture");
    return count;
  });
  await viewer.waitForFunction(
    (count) => window.pipSockets.length > count &&
      window.pipSockets.at(-1).readyState === WebSocket.OPEN,
    sockets, { polling: 100, timeout: 20000 },
  );
  await viewer.getByText("Conectado", { exact: true }).waitFor();
  assert(await viewer.evaluate(() =>
    document.pictureInPictureElement === window.pipVideo &&
    window.pipVideo.srcObject === window.pipStream,
  ), "signaling rotation keeps native PiP while its page is in the background");
  const rotatedFrames = await viewer.evaluate(() => window.pipVideo.getVideoPlaybackQuality().totalVideoFrames);
  await viewer.waitForFunction(
    (frames) => window.pipVideo.getVideoPlaybackQuality().totalVideoFrames > frames + 2,
    rotatedFrames, { polling: 100, timeout: 20000 },
  );
  for (const affected of [host, viewer]) {
    const before = await affected.evaluate(() => {
      const peer = window.pipPeers.find((peer) => peer.connectionState === "connected");
      // Exercise the transport-recovery branch, then let native RTP reconnect.
      Object.defineProperty(peer, "connectionState", {
        configurable: true, get: () => "disconnected",
      });
      const sockets = window.pipSockets.length;
      window.pipSockets.at(-1).close(4000, "Reconnect with media replacement fixture");
      return sockets;
    });
    await affected.waitForFunction(
      (count) => window.pipSockets.length > count &&
        window.pipSockets.at(-1).readyState === WebSocket.OPEN,
      before,
      { polling: 100, timeout: 20000 },
    );
    await affected.getByText("Conectado", { exact: true }).waitFor();
    await viewer.waitForFunction(
      () => document.querySelector("video")?.videoWidth > 0,
      null, { polling: 100, timeout: 20000 },
    );
    assert(await viewer.evaluate(() =>
      document.querySelector("video") === window.pipVideo &&
      document.pictureInPictureElement === window.pipVideo &&
      window.pipVideo.srcObject === window.pipStream,
    ), "reconnecting must keep the native PiP video and stream");
    const frames = await viewer.evaluate(() => window.pipVideo.getVideoPlaybackQuality().totalVideoFrames);
    await viewer.waitForFunction(
      (frames) => window.pipVideo.getVideoPlaybackQuality().totalVideoFrames > frames + 2,
      frames,
      { polling: 100, timeout: 20000 },
    );
  }
  await background.close();
  console.log("PASS background PiP resumes frames after signaling-only rotation and host/viewer reconnection with native peer replacement");
  await exit(viewer).click();
  await viewer.waitForFunction(() => !document.pictureInPictureElement);
  await expect(pip(viewer)).toHaveAttribute("aria-pressed", "false");
  await pip(viewer).click();
  await viewer.waitForFunction(() => !!document.pictureInPictureElement);
  await viewer.evaluate(() => document.exitPictureInPicture());
  await expect(pip(viewer)).toHaveAttribute("aria-pressed", "false");
  console.log("PASS native Chrome PiP: enter, exit, external close and continuous received video on the same element/stream");

  await viewer.getByRole("button", { name: "Tela cheia", exact: true }).click();
  await viewer.waitForFunction(() => !!document.fullscreenElement);
  await pip(viewer).click();
  await viewer.waitForFunction(() => document.pictureInPictureElement === window.pipVideo);
  await exit(viewer).click();
  await viewer.evaluate(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
  });
  console.log("PASS entering native PiP from fullscreen keeps the video intact");

  await viewer.evaluate(() => {
    window.pipVideo.requestPictureInPicture = () =>
      Promise.reject(new DOMException("Denied fixture", "NotAllowedError"));
  });
  await pip(viewer).click();
  await expect(viewer.getByText("Não foi possível abrir o Picture-in-Picture. Tente novamente.", { exact: true })).toBeVisible();
  await expect(pip(viewer)).toBeEnabled();
  await viewer.evaluate(() => { delete window.pipVideo.requestPictureInPicture; });
  await pip(viewer).click();
  await viewer.waitForFunction(() => !!document.pictureInPictureElement);
  await exit(viewer).click();
  console.log("PASS rejected native request reports an error and remains retryable");

  await viewer.evaluate(() => {
    Object.defineProperty(document, "pictureInPictureEnabled", { configurable: true, value: false });
    window.pipVideo.dispatchEvent(new Event("loadedmetadata"));
  });
  await expect(pip(viewer)).toHaveCount(0);
  console.log("PASS unsupported browser hides the PiP control");

  await viewer.evaluate(() => {
    window.presentationMode = "inline";
    Object.defineProperty(window.pipVideo, "webkitPresentationMode", {
      configurable: true, get: () => window.presentationMode,
    });
    window.pipVideo.webkitSupportsPresentationMode = (mode) => mode === "picture-in-picture";
    window.pipVideo.webkitSetPresentationMode = (mode) => {
      window.presentationMode = mode;
      window.pipVideo.dispatchEvent(new Event("webkitpresentationmodechanged"));
    };
    window.pipVideo.dispatchEvent(new Event("loadedmetadata"));
  });
  await expect(pip(viewer)).toBeEnabled();
  await pip(viewer).click();
  await expect(exit(viewer)).toHaveAttribute("aria-pressed", "true");
  await exit(viewer).click();
  await expect(pip(viewer)).toHaveAttribute("aria-pressed", "false");
  await pip(viewer).click();
  await viewer.evaluate(() => window.pipVideo.webkitSetPresentationMode("inline"));
  await expect(pip(viewer)).toHaveAttribute("aria-pressed", "false");
  console.log("PASS simulated Safari presentation API and external mode changes");

  await viewer.evaluate(() => {
    delete document.pictureInPictureEnabled;
    delete window.pipVideo.webkitPresentationMode;
    delete window.pipVideo.webkitSupportsPresentationMode;
    delete window.pipVideo.webkitSetPresentationMode;
    window.pipVideo.dispatchEvent(new Event("loadedmetadata"));
  });
  await fs.mkdir("work/screenshots", { recursive: true });
  for (const width of [390, 320]) {
    await viewer.setViewportSize({ width, height: 844 });
    await expect(pip(viewer)).toBeInViewport();
    await expect(viewer.getByRole("button", { name: "Tela cheia", exact: true })).toBeInViewport();
    assert(await viewer.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const tops = await viewer.locator('[aria-label="Controles do player"] button').evaluateAll(
      (buttons) => buttons.map((button) => button.getBoundingClientRect().top),
    );
    assert(Math.max(...tops) - Math.min(...tops) < 2, `controls remain on one row at ${width}px: ${tops.join(",")}`);
    await viewer.screenshot({ path: `work/screenshots/picture-in-picture-${width}.png` });
  }
  await pip(viewer).click();
  await viewer.waitForFunction(() => !!document.pictureInPictureElement);
  await host.getByRole("button", { name: "Parar tela", exact: true }).click();
  await viewer.waitForFunction(() => !document.pictureInPictureElement && !document.querySelector("video"));
  await expect(pip(viewer)).toHaveCount(0);
  host.once("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL(origin + "/");
  assert.deepEqual(errors, []);
  console.log("PASS mobile controls fit and stopping the transmission closes native PiP");
  console.log("LIMITS: synthetic capture and native desktop Chrome; Safari fallback is simulated, not an iPhone validation.");
} catch (error) {
  for (const page of pages) {
    console.log("RECOVERY", pages.indexOf(page), await page.evaluate(() => ({
      status: document.querySelector("header")?.innerText,
      stage: document.querySelector('[aria-label="Palco principal"]')?.innerText,
      pip: document.pictureInPictureElement === window.pipVideo,
      sameVideo: document.querySelector("video") === window.pipVideo,
      videos: [...document.querySelectorAll("video")].map(video => ({
        width: video.videoWidth, paused: video.paused, stream: video.srcObject?.id,
        tracks: video.srcObject?.getTracks().map(track => ({kind:track.kind,state:track.readyState,muted:track.muted})),
      })),
      peers: window.pipPeers.map(peer => ({ state:peer.connectionState, signaling:peer.signalingState })),
    })));
  }
  throw error;
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
