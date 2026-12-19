(() => {
  if (window.__entreRoom) {
    window.__entreRoom();
    return;
  }
  let connected = true;
  window.__entreRoom = () => (connected = true);
  window.addEventListener("message", (e) => {
    if (
      connected &&
      e.source === window &&
      e.origin === location.origin &&
      e.data?.source === "entre-room"
    )
      chrome.runtime.sendMessage({ ...e.data, type: "state" }).catch(() => {});
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m.type === "disconnect") connected = false;
    if (m.type === "command" && connected)
      window.postMessage(
        { source: "entre-extension", type: "command", watch: m.watch },
        location.origin,
      );
  });
  window.postMessage(
    { source: "entre-extension", type: "hello" },
    location.origin,
  );
})();
