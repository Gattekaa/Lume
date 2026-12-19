import { InviteLink } from "@/components/invite-link";
import { Logo, iconButton } from "@/components/ui";
import { Gear } from "@phosphor-icons/react";
import type { RefObject } from "react";
type Props = {
  expanded: boolean;
  title?: string;
  connected: boolean;
  statusText: string;
  inviteUrl: string;
  active: boolean;
  settings: boolean;
  onSettings: () => void;
  settingsToggle: RefObject<HTMLButtonElement | null>;
};
export function RoomHeader({
  expanded,
  title,
  connected,
  statusText,
  inviteUrl,
  active,
  settings,
  onSettings,
  settingsToggle,
}: Props) {
  return (
    <header
      className={`${expanded ? "hidden" : "flex"} min-h-16 shrink-0 flex-nowrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6`}
    >
      <div className="flex shrink-0 flex-col items-start gap-1 md:flex-row md:items-center md:gap-4 lg:gap-6">
        <Logo />
        <span className="hidden h-5 w-px bg-line md:block" aria-hidden="true" />
        <div className="flex items-center gap-3">
          <h1 className="hidden text-sm font-medium md:block">
            {title || "Sala privada"}
          </h1>
          <span
            role="status"
            className="flex items-center gap-1.5 text-xs text-muted"
          >
            <span
              className={`size-1.5 rounded-full ${connected ? "bg-accent" : "bg-[#d3b78d]"}`}
            />
            {statusText}
          </span>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        {inviteUrl && active && <InviteLink url={inviteUrl} />}
        <button
          ref={settingsToggle}
          aria-controls={settings ? "room-settings" : undefined}
          aria-label="Configurações da sala"
          aria-expanded={settings}
          onClick={onSettings}
          className={`${iconButton} ${settings ? "border-accent text-accent" : ""}`}
        >
          <Gear size={19} />
        </button>
      </div>
    </header>
  );
}
