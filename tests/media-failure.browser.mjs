/** Fault injection, not a NAT/firewall test. Application must run on :3000.
 * node tests/media-failure.browser.mjs
 */
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const origin = "http://localhost:3000",
  backend = "http://localhost:3000/api";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const contexts = [],
  errors = [];
async function post(path, body) {
  const response = await fetch(backend + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });
  const value = await response.json();
  assert(response.ok, JSON.stringify(value));
  return value;
}
async function enter(member) {
  const context = await browser.newContext();
  contexts.push(context);
  await context.addInitScript((member) => {
    sessionStorage.setItem(
      `entre:room:${member.roomId}`,
      JSON.stringify(member),
    );
    window.__mediaPeers = [];
    const Native = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args);
        window.__mediaPeers.push(this);
      }
      // Native peer objects and UI lifecycle, with negotiation intentionally hung.
      setRemoteDescription() {
        return new Promise(() => {});
      }
    };
  }, member);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/room/${member.roomId}`);
  await page.waitForFunction(
    () =>
      document.querySelector("#chat-text") &&
      !document.querySelector("#chat-text").disabled,
  );
  return page;
}
try {
  const owner = await post("/rooms", {
    title: "Isolamento de falha de mídia",
    name: "Controle isolado",
  });
  const guest = await post(`/invites/${owner.invite}/join`, {
    name: "Pessoa isolada",
  });
  const host = await enter(owner),
    participant = await enter(guest);
  for (const page of [host, participant]) {
    await page.waitForFunction(() =>
      window.__mediaPeers.some((peer) => peer.connectionState !== "closed"),
    );
  }
  const started = Date.now();
  await Promise.all(
    [host, participant].map((page) =>
      expect(
        page.getByText(
          "A rede pode impedir a conexão direta de áudio ou tela. O chat continua disponível. Tente novamente.",
          { exact: true },
        ),
      ).toBeVisible({ timeout: 25000 }),
    ),
  );
  assert(
    Date.now() - started < 25000,
    "media attempt must terminate within bounded timeout",
  );
  for (const page of [host, participant]) {
    await expect(
      page.getByText(
        "A rede pode impedir a conexão direta de áudio ou tela. O chat continua disponível. Tente novamente.",
        { exact: true },
      ),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Configurações da sala", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Reconectar mídia", exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Fechar", exact: true }).click();
    assert(
      await page.evaluate(() =>
        window.__mediaPeers.every((pc) => pc.connectionState === "closed"),
      ),
      "timed-out peers must close",
    );
  }
  console.log(
    "PASS injected negotiation hang: both clients show finite media failure, close native peers, and offer retry",
  );
  const peerCount = await host.evaluate(() => window.__mediaPeers.length);
  for (const page of [host, participant])
    await page
      .getByRole("button", { name: "Mostrar chat", exact: true })
      .click();
  const text = "Chat permanece funcional após falha WebRTC";
  await host.getByLabel("Mensagem", { exact: true }).fill(text);
  await host
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await expect(participant.getByRole("log")).toContainText(text);
  console.log("PASS chat sends and arrives after media timeout");
  const watch = {
    content: "https://archive.org/details/lume-fixture",
    position: 5,
    playing: true,
    buffering: false,
  };
  await host.evaluate(
    (watch) =>
      window.postMessage(
        { source: "entre-extension", type: "command", watch },
        location.origin,
      ),
    watch,
  );
  for (const page of [host, participant])
    await expect(
      page.getByRole("status", { name: "Status da sincronização" }),
    ).toHaveText("Reproduzindo no player externo");
  await host.evaluate(
    (watch) =>
      window.postMessage(
        { source: "entre-extension", type: "command", watch },
        location.origin,
      ),
    { ...watch, playing: false },
  );
  await expect(
    participant.getByRole("status", { name: "Status da sincronização" }),
  ).toHaveText("Reprodução pausada");
  assert.equal(
    await host.evaluate(() => window.__mediaPeers.length),
    peerCount,
    "chat/watch snapshots must not restart failed peers silently",
  );
  assert(
    await host.evaluate(() =>
      window.__mediaPeers.every((peer) => peer.connectionState === "closed"),
    ),
  );
  console.log(
    "PASS external playback status updates after media failure; no internal player or automatic retry loop",
  );
  await host
    .getByRole("button", { name: "Configurações da sala", exact: true })
    .click();
  await host
    .getByRole("button", { name: "Reconectar mídia", exact: true })
    .click();
  await host.waitForFunction(
    () => window.__mediaPeers.at(-1).connectionState !== "closed",
  );
  assert(
    await host.evaluate(
      (count) => window.__mediaPeers.length > count,
      peerCount,
    ),
    "manual retry creates a fresh native peer",
  );
  console.log("PASS manual retry starts a fresh bounded media attempt");
  host.once("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Sair", exact: true }).click();
  await host.waitForURL(origin + "/");
  assert.deepEqual(errors, [], "no browser exceptions");
  console.log(
    "LIMIT: negotiation promise deliberately blocked in local Chrome; this does not validate a real restrictive network.",
  );
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
