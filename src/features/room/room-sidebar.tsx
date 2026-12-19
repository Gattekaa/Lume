import type { ComponentProps } from "react";
import { ChatCircle, Users, X } from "@phosphor-icons/react";
import { ChatPanel } from "./chat-panel";
import { ParticipantList } from "./participant-list";
import { RoomSettings } from "./room-settings";
type Props = {
  expanded: boolean;
  visible: boolean;
  settingsVisible: boolean;
  tab: "chat" | "people";
  requestCount: number;
  onCloseChat: () => void;
  onSelectTab: (tab: "chat" | "people") => void;
  settings: ComponentProps<typeof RoomSettings>;
  chat: ComponentProps<typeof ChatPanel>;
  participants: ComponentProps<typeof ParticipantList>;
};
export function RoomSidebar({
  expanded,
  visible,
  settingsVisible,
  tab,
  requestCount,
  onCloseChat,
  onSelectTab,
  settings,
  chat,
  participants,
}: Props) {
  return (
    <aside
      id="room-sidebar"
      aria-label="Chat e participantes"
      aria-hidden={!visible}
      data-overlay={expanded}
      className={`room-sidebar ${visible ? "flex" : "hidden"} min-h-0 min-w-0 flex-col ${expanded ? "pointer-events-none" : "border-l border-line bg-surface"}`}
    >
      {settingsVisible && !expanded ? (
        <RoomSettings {...settings} />
      ) : (
        <>
          <div
            className={`${expanded ? "pointer-events-auto justify-end px-2" : "min-h-14 gap-5 border-b border-line px-5"} flex shrink-0 items-stretch`}
          >
            <button
              aria-label="Fechar chat"
              className={`my-auto flex size-9 shrink-0 items-center justify-center rounded text-muted hover:bg-panel ${expanded ? "bg-black/85 text-white backdrop-blur-md" : "lg:hidden"}`}
              onClick={onCloseChat}
            >
              <X size={18} />
            </button>
            <button
              hidden={expanded}
              onClick={() => onSelectTab("chat")}
              className={`flex items-center gap-2 border-b-2 text-sm ${tab === "chat" ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
            >
              <ChatCircle size={17} />
              Conversa
            </button>
            <button
              hidden={expanded}
              onClick={() => onSelectTab("people")}
              className={`flex items-center gap-2 border-b-2 text-sm ${tab === "people" ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
            >
              <Users size={17} />
              Pessoas
              {requestCount > 0 && (
                <span className="flex size-5 items-center justify-center rounded bg-accent text-xs text-accent-ink">
                  {requestCount}
                </span>
              )}
            </button>
          </div>
          {tab === "chat" || expanded ? (
            <ChatPanel {...chat} />
          ) : (
            <ParticipantList {...participants} />
          )}
        </>
      )}
    </aside>
  );
}
