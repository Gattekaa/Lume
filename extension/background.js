chrome.runtime.onMessage.addListener((message, sender, respond) => {
  (async () => {
    const s = await chrome.storage.session.get(["roomTab", "playerTab"]);
    if (message.type === "disconnect") {
      for (const tabId of [s.roomTab, s.playerTab])
        if (tabId)
          await chrome.tabs
            .sendMessage(tabId, { type: "disconnect" })
            .catch(() => {});
      await chrome.storage.session.clear();
      return;
    }
    if (message.type === "state" && sender.tab?.id === s.roomTab) {
      await chrome.storage.session.set({ roomId: message.roomId });
      if (s.playerTab)
        await chrome.tabs.sendMessage(s.playerTab, message).catch(() => {});
    }
    if (
      message.type === "command" &&
      sender.tab?.id === s.playerTab &&
      s.roomTab
    )
      await chrome.tabs.sendMessage(s.roomTab, message).catch(() => {});
  })()
    .then(() => respond({ ok: true }))
    .catch(() => respond({ ok: false }));
  return true;
});
chrome.tabs.onRemoved.addListener(async (id) => {
  const s = await chrome.storage.session.get(["roomTab", "playerTab"]);
  if (id === s.roomTab) {
    if (s.playerTab)
      await chrome.tabs
        .sendMessage(s.playerTab, { type: "disconnect" })
        .catch(() => {});
    await chrome.storage.session.clear();
  } else if (id === s.playerTab)
    await chrome.storage.session.remove("playerTab");
});
