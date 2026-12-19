"use client";

import { ExtensionBridge } from "@/components/extension-bridge";
import { playerSurfaceStyles } from "@/components/player-portal-styles";
import { PlayerPortalContext } from "@/components/player-portal";
import { StatusPage } from "@/components/status-page";
import { RemoteAudio } from "@/features/room/remote-audio";
import { RoomHeader } from "@/features/room/room-header";
import { RoomSidebar } from "@/features/room/room-sidebar";
import { RoomStage } from "@/features/room/room-stage";
import { RoomToolbar } from "@/features/room/room-toolbar";
import { useRoomController } from "@/features/room/use-room-controller";

export function RoomClient({ id }: { id: string }) {
  const room = useRoomController(id);
  const { layout } = room;

  if (room.accessFailure) return <StatusPage {...room.accessFailure} alert />;

  return (
    <div
      id="room-shell"
      data-expanded={layout.expanded}
      className="flex h-[100dvh] min-h-0 flex-col overflow-hidden bg-canvas text-fg"
    >
      <ExtensionBridge {...room.extension} />
      <RoomHeader {...room.header} />
      <main
        ref={layout.element}
        id="main"
        data-expanded={layout.expanded}
        className={`min-h-0 min-w-0 flex-1 overflow-hidden bg-canvas text-fg ${layout.expanded ? "fixed inset-0 z-40 h-[100dvh]" : "relative"}`}
      >
        <div
          ref={layout.setPortal}
          data-room-surface
          className={playerSurfaceStyles}
          data-rotated={layout.rotated}
        >
          <PlayerPortalContext.Provider value={layout.portal ?? undefined}>
            <div
              className={`grid h-full min-h-0 grid-cols-[minmax(0,1fr)] ${room.sidebar.visible && !layout.expanded ? "@5xl/room:grid-cols-[minmax(0,1fr)_320px]" : ""}`}
              data-chat={room.sidebar.visible}
              data-expanded={layout.expanded}
            >
              <div
                className={`flex min-w-0 flex-col min-h-0 overflow-hidden ${layout.expanded ? "" : "px-3 pb-3 pt-2 sm:px-6 sm:pb-5"}`}
              >
                <RoomToolbar {...room.toolbar} />
                <RoomStage {...room.stage} />
                <div className={layout.expanded ? "hidden" : ""}>
                  {Object.entries(room.remoteAudio).map(
                    ([participantId, stream]) => (
                      <RemoteAudio key={participantId} stream={stream} />
                    ),
                  )}
                </div>
              </div>
              <RoomSidebar {...room.sidebar} />
            </div>
          </PlayerPortalContext.Provider>
        </div>
      </main>
    </div>
  );
}
