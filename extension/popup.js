const status = document.querySelector("#status");
async function refresh() {
  const s = await chrome.storage.session.get([
    "roomTab",
    "playerTab",
    "roomId",
  ]);
  status.textContent = s.roomTab
    ? `Sala ${s.roomId ?? "aguardando"} conectada · ${s.playerTab ? "player conectado" : "abra o player"}`
    : "Desconectada";
}
for (const kind of ["room", "player"])
  document.querySelector("#" + kind).onclick = async () => {
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const url = new URL(tab.url);
      if (
        kind === "room" &&
        !(
          globalThis.LUME_EXTENSION_CONFIG?.roomOrigins?.includes(url.origin) &&
          /^\/room\//.test(url.pathname)
        )
      )
        throw new Error(
          "Abra uma sala no site de onde você baixou esta extensão.",
        );
      if (
        kind === "player" &&
        !(
          url.origin === "https://archive.org" &&
          /^\/details\/[\w.-]+\/?$/.test(url.pathname)
        )
      )
        throw new Error(
          "Abra um item de vídeo público em archive.org/details/…",
        );
      await chrome.storage.session.set({ [kind + "Tab"]: tab.id });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: [kind + ".js"],
      });
      await refresh();
    } catch (e) {
      status.textContent = e.message;
    }
  };
document.querySelector("#disconnect").onclick = async () => {
  await chrome.runtime.sendMessage({ type: "disconnect" });
  await refresh();
};
refresh();
