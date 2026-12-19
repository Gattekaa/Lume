// Experimental Internet Archive public HTML5 adapter. No DRM, cookies or credentials.
(() => {
  if (window.__entrePlayer) {
    window.__entrePlayer();
    return;
  }
  window.__entrePlayer = () => (connected = true);
  let connected = true,
    state = null,
    controller = false,
    receivedAt = 0,
    applyingUntil = 0,
    lastSeq = -1;
  const videos = new WeakSet();
  const content = () => location.origin + location.pathname.replace(/\/$/, "");
  const note = document.createElement("div");
  note.textContent = "Lume · aguardando sala";
  note.setAttribute("role", "status");
  document.documentElement.append(note);
  function command(v) {
    if (!connected || !controller || Date.now() < applyingUntil) return;
    chrome.runtime
      .sendMessage({
        type: "command",
        watch: {
          content: content(),
          position: v.currentTime,
          playing: !v.paused,
          buffering: v.readyState < 3,
        },
      })
      .catch(() => {});
  }
  const timer = setInterval(() => {
    if (!connected) return;
    const v = document.querySelector("video");
    if (!v) {
      note.textContent = "Lume · player HTML5 não encontrado";
      return;
    }
    if (!videos.has(v)) {
      videos.add(v);
      for (const e of ["play", "pause", "seeked", "waiting", "canplay"])
        v.addEventListener(e, () => command(v));
    }
    if (controller) {
      note.textContent = "Lume · você controla a sala";
      if (Date.now() - receivedAt > 5000) {
        command(v);
        receivedAt = Date.now();
      }
      return;
    }
    if (!state) return;
    if (state.watch.content !== content()) {
      note.textContent = "Lume · abra o mesmo conteúdo do controlador";
      return;
    }
    const w = state.watch;
    const target =
      w.position +
      (w.playing && !w.buffering
        ? Math.max(0, state.serverNow + Date.now() - receivedAt - w.updatedAt) /
          1000
        : 0);
    const drift = target - v.currentTime;
    applyingUntil = Date.now() + 800;
    if (Math.abs(drift) > 1.5 && Number.isFinite(v.duration))
      v.currentTime = Math.min(target, v.duration - 0.1);
    v.playbackRate = Math.abs(drift) < 0.12 ? 1 : drift > 0 ? 1.03 : 0.97;
    if (w.playing && !w.buffering && v.paused)
      v.play().catch(() => {
        note.textContent = "Lume · clique no play para permitir reprodução";
      });
    else if ((!w.playing || w.buffering) && !v.paused) v.pause();
  }, 500);
  chrome.runtime.onMessage.addListener((m) => {
    if (m.type === "disconnect") {
      connected = false;
      document.querySelectorAll("video").forEach((v) => (v.playbackRate = 1));
      note.textContent = "Lume · desconectada";
    }
    if (
      m.type === "state" &&
      m.watch?.seq === 0 &&
      state &&
      m.watch.updatedAt > state.watch.updatedAt
    )
      lastSeq = -1;
    if (m.type === "state" && m.watch?.seq >= lastSeq) {
      state = m;
      lastSeq = m.watch.seq;
      receivedAt = Date.now();
      controller = m.controller;
      note.textContent = "Lume · sala conectada";
    }
  });
})();
