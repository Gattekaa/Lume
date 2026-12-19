"use client";

import { useEffect, useRef, useState } from "react";

export function useRoomPanels() {
  const [chatVisible, setChatVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [tab, setTab] = useState<"chat" | "people">("chat");
  // The panel may unmount when switching tabs; its draft belongs to this lifecycle.
  const [draft, setDraft] = useState("");
  const settingsPanel = useRef<HTMLElement>(null);
  const settingsToggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (settingsVisible) settingsPanel.current?.focus({ preventScroll: true });
  }, [settingsVisible]);

  function toggleChat() {
    setSettingsVisible(false);
    setTab("chat");
    setChatVisible((visible) => !visible);
  }

  function closeSettings() {
    setSettingsVisible(false);
    settingsToggle.current?.focus({ preventScroll: true });
  }

  return {
    chatVisible,
    settingsVisible,
    tab,
    draft,
    setDraft,
    settingsPanel,
    settingsToggle,
    toggleChat,
    showPeople: () => {
      setSettingsVisible(false);
      setTab("people");
      setChatVisible(true);
    },
    closeChat: () => setChatVisible(false),
    toggleSettings: () => setSettingsVisible((visible) => !visible),
    closeSettings,
    selectTab: (next: "chat" | "people") => setTab(next),
  };
}
