import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=document-user-activation-required"],
});
const contexts = [],
  errors = [];
await fs.mkdir("work/screenshots", { recursive: true });
async function page() {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  contexts.push(context);
  await context.addInitScript(() => {
    window.captureCalls = [];
    window.captureMode = "success";
    window.captureTracks = [];
    window.captureAudio = false;
    navigator.mediaDevices.getDisplayMedia = async () => {
      window.captureCalls.push({
        activation: navigator.userActivation.isActive,
      });
      if (window.captureMode === "cancel")
        throw new DOMException("Fixture cancellation", "NotAllowedError");
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      const ctx = c.getContext("2d");
      let frame = 0;
      const timer = setInterval(() => {
        ctx.fillStyle = frame++ % 2 ? "#33463d" : "#2b3b34";
        ctx.fillRect(0, 0, 1280, 720);
        ctx.fillStyle = "#edf0f2";
        ctx.font = "42px sans-serif";
        ctx.fillText("Transmissão de teste · " + frame, 70, 100);
      }, 40);
      const stream = c.captureStream(25);
      let audio;
      if (window.captureAudio) {
        audio = new AudioContext();
        await audio.resume();
        const oscillator = audio.createOscillator(),
          destination = audio.createMediaStreamDestination();
        oscillator.connect(destination);
        oscillator.start();
        stream.addTrack(destination.stream.getAudioTracks()[0]);
      }
      for (const track of stream.getTracks()) {
        window.captureTracks.push(track);
        const stop = track.stop.bind(track);
        track.stop = () => {
          stop();
          clearInterval(timer);
          void audio?.close().catch(() => {});
        };
      }
      return stream;
    };
    const original = HTMLMediaElement.prototype.play;
    window.playMode = "normal";
    window.audioApproved = false;
    document.addEventListener(
      "click",
      (event) => {
        if (
          event.target.closest?.("button")?.textContent.includes("Ativar áudio")
        )
          window.audioApproved = true;
      },
      true,
    );
    HTMLMediaElement.prototype.play = function () {
      if (this.tagName === "VIDEO" && this.srcObject) {
        if (window.playMode === "abort-once") {
          window.playMode = "normal";
          const playing = original.call(this);
          playing.catch(() => {});
          return new Promise((_, reject) =>
            setTimeout(
              () =>
                reject(
                  new DOMException("Stale interrupted play", "AbortError"),
                ),
              80,
            ),
          );
        }
        if (
          window.playMode === "block-audio" &&
          !this.muted &&
          this.srcObject.getAudioTracks().length &&
          !window.audioApproved
        ) {
          return Promise.reject(
            new DOMException(
              "Audible autoplay denied by fixture",
              "NotAllowedError",
            ),
          );
        }
      }
      return original.call(this);
    };
  });
  const p = await context.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
async function connected(p) {
  await p.waitForURL("**/room/**");
  await p.getByText("Conectado", { exact: true }).waitFor();
}
async function received(p) {
  await p.waitForFunction(
    () => {
      const v = document.querySelector("video");
      return v?.videoWidth > 0 && !v.paused;
    },
    null,
    { timeout: 20000 },
  );
}
try {
  const host = await page();
  await host.goto("http://localhost:3000/new");
  await connected(host);
  const invite = await host
    .getByRole("textbox", { name: "Link de convite", exact: true })
    .inputValue();
  const guest = await page();
  await guest.goto(invite);
  await connected(guest);
  await host.evaluate(() => (window.captureMode = "cancel"));
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await expect(
    host.getByRole("alert").filter({ hasText: "A captura foi cancelada" }),
  ).toContainText("cancelada");
  await expect(
    host.getByRole("button", { name: "Compartilhar tela", exact: true }),
  ).toBeEnabled();
  await expect(
    guest.getByRole("button", { name: "Pedir para apresentar", exact: true }),
  ).toBeVisible();
  assert.equal(await host.evaluate(() => window.captureCalls.length), 1);
  console.log("PASS cancellation leaves no presentation slot reserved");
  await host.evaluate(() => (window.captureMode = "success"));
  await guest.evaluate(() => (window.playMode = "abort-once"));
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await host.getByRole("button", { name: "Parar tela", exact: true }).waitFor();
  await received(guest);
  assert.deepEqual(
    await host.evaluate(() => window.captureCalls),
    [{ activation: true }, { activation: true }],
    "each click invokes capture directly under user activation",
  );
  await expect(
    guest.getByRole("button", {
      name: /^(Apresentar|Compartilhar tela|Escolher tela ou janela|Reproduzir mídia|Ativar áudio|Tentar reproduzir)$/,
    }),
  ).toHaveCount(0);
  await guest.screenshot({ path: "work/screenshots/sharing-guest.png" });
  console.log(
    "PASS one click starts capture; no second app step, no disabled presentation action or stale play overlay on guest",
  );
  await host.getByRole("button", { name: "Parar tela", exact: true }).click();
  await expect(
    guest.getByRole("button", { name: "Pedir para apresentar", exact: true }),
  ).toBeVisible();
  // Authorization still requires the host; requesting never captures a guest device.
  await guest
    .getByRole("button", { name: "Pedir para apresentar", exact: true })
    .click();
  await expect(
    guest.getByRole("button", { name: "Aguardando autorização", exact: true }),
  ).toBeDisabled();
  assert.equal(await guest.evaluate(() => window.captureCalls.length), 0);
  await host.getByRole("button", { name: "Mostrar chat", exact: true }).click();
  await host.getByRole("button", { name: /^Pessoas/ }).click();
  await host
    .getByRole("button", { name: "Permitir apresentar", exact: true })
    .click();
  await guest
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await guest
    .getByRole("button", { name: "Parar tela", exact: true })
    .waitFor();
  await received(host);
  assert.deepEqual(await guest.evaluate(() => window.captureCalls), [
    { activation: true },
  ]);
  await guest.getByRole("button", { name: "Parar tela", exact: true }).click();
  await expect(
    host.getByRole("button", { name: "Compartilhar tela", exact: true }),
  ).toBeVisible();
  console.log(
    "PASS guest approval remains server-authorized; approved guest uses one capture click",
  );
  // Explicit audible-autoplay denial fixture until the audio action is clicked.
  const audioGuest = await page();
  await audioGuest.goto(invite);
  await connected(audioGuest);
  await audioGuest.evaluate(() => (window.playMode = "block-audio"));
  await host.evaluate(() => (window.captureAudio = true));
  await host
    .getByRole("button", { name: "Compartilhar tela", exact: true })
    .click();
  await host.getByRole("button", { name: "Parar tela", exact: true }).waitFor();
  await received(audioGuest);
  await audioGuest.waitForFunction(
    () =>
      document.querySelector("video")?.srcObject?.getAudioTracks().length > 0,
  );
  await expect(
    audioGuest.getByRole("button", { name: "Ativar áudio", exact: true }),
  ).toBeVisible();
  await expect(
    audioGuest.getByText("O navegador bloqueou o áudio automático.", {
      exact: true,
    }),
  ).toBeVisible();
  assert.equal(
    await audioGuest.locator("video").evaluate((v) => v.muted),
    true,
  );
  await audioGuest.screenshot({
    path: "work/screenshots/sharing-audio-blocked.png",
  });
  await audioGuest
    .getByRole("button", { name: "Ativar áudio", exact: true })
    .click();
  await expect(
    audioGuest.getByRole("button", { name: "Ativar áudio", exact: true }),
  ).toHaveCount(0);
  assert.equal(
    await audioGuest.locator("video").evaluate((v) => v.muted),
    false,
  );
  await received(audioGuest);
  console.log(
    "PASS blocked audio falls back to automatic muted video; explicit audio action unlocks sound and clears feedback",
  );
  host.once("dialog", (d) => d.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL("http://localhost:3000/");
  await host.waitForFunction(() =>
    window.captureTracks.every((t) => t.readyState === "ended"),
  );
  assert.deepEqual(errors, []);
} finally {
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
}
