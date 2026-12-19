"use client";

import type { ComponentProps } from "react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChatNotifications } from "@/components/chat-notifications";
import type { PlayerActions } from "@/components/player-controls";
import { useRoomFullscreen } from "@/lib/fullscreen";
import { useMedia } from "@/lib/media";
import { readable } from "@/lib/api";
import { useRoomSession } from "./use-room-session";
import { useRoomCommands } from "./use-room-commands";
import { useRoomPanels } from "./use-room-panels";
import {
  getPresentationControl,
  type PresentationState,
} from "./presentation-model";
import type { RoomHeader } from "./room-header";
import type { RoomToolbar } from "./room-toolbar";
import type { RoomStage } from "./room-stage";
import type { RoomSidebar } from "./room-sidebar";

export function useRoomController(roomId: string) {
  const router = useRouter();
  const panels = useRoomPanels();
  const { previews, notify } = useChatNotifications(panels.chatVisible, roomId);
  const session = useRoomSession(roomId, notify);
  const { room, join, socket } = session;
  const selfId = join?.participantId ?? "";
  const media = useMedia({
    socket,
    room,
    roomSnapshot: session.mediaRoom,
    selfId,
  });
  const element = useRef<HTMLElement>(null);
  const fullscreen = useRoomFullscreen(element);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [device, setDevice] = useState("");
  const [supportsCapture, setSupportsCapture] = useState(true);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDevice(sessionStorage.getItem("entre:mic-device") || "");
    setSupportsCapture(!!navigator.mediaDevices?.getDisplayMedia);
  }, [roomId]);

  useEffect(() => {
    const messageLog = bottom.current?.parentElement;
    if (messageLog) messageLog.scrollTop = messageLog.scrollHeight;
  }, [
    room?.messages.length,
    session.pending.length,
    panels.chatVisible,
    panels.tab,
    panels.settingsVisible,
    fullscreen.expanded,
  ]);

  const isOwner = join?.role === "owner";
  const presenterId =
    room?.closed || session.removed ? null : room?.presenterId ?? null;
  const isSelfPresenting = !!join && presenterId === selfId;
  const isConnected =
    !!socket?.connected && !!room && !room.closed && !session.removed;
  const commands = useRoomCommands({
    roomId,
    socket,
    isOwner,
    canPresent: isOwner || isSelfPresenting,
    hasRequested: room?.requests.includes(selfId) ?? false,
    startScreen: media.startScreen,
    onInviteChanged: session.setInvite,
    onError: session.setError,
    onLeave: () => router.push("/"),
  });
  const presentation: PresentationState = {
    presenterId,
    presenter: room?.participants.find(
      (participant) => participant.id === presenterId,
    ),
    isSelfPresenting,
    isOwner,
    hasRequested:
      commands.presentationRequested || (room?.requests.includes(selfId) ?? false),
    isConnected,
    supportsCapture,
    isBusy: commands.busy,
  };

  async function chooseMicrophone(value: string) {
    if (media.mic && !(await media.toggleMic(value || undefined, true))) return;
    setDevice(value);
    sessionStorage.setItem("entre:mic-device", value);
  }

  const controls: PlayerActions = {
    onLeave: commands.leave,
    leaveDisabled: !isConnected || commands.busy,
    presentation: getPresentationControl(presentation, {
      hasLocalCapture: !!media.localScreen,
      onStop:
        isSelfPresenting && media.localScreen
          ? media.stopScreen
          : commands.stopPresentation,
    }),
    microphone: {
      enabled: media.mic,
      speaking: media.speaking,
      disabled: !isConnected,
      device,
      devices: media.devices,
      onDevice: chooseMicrophone,
      onToggle: async () => {
        await media.toggleMic(media.mic ? undefined : device || undefined);
      },
    },
    expanded: fullscreen.expanded,
    native: fullscreen.native,
    supported: fullscreen.supported,
    chatVisible: panels.chatVisible,
    onFullscreen: () => void fullscreen.toggle(),
    onChat: panels.toggleChat,
  };
  if (presentation.presenter && !isSelfPresenting) {
    controls.settings = {
      quality: media.quality,
      frameRate: media.frameRate,
      priority: media.priority,
      onPriority: media.setPriority,
      onFrameRate: media.setFrameRate,
      onQuality: media.setQuality,
      disabled: !isConnected || media.qualityChanging,
      notice: media.qualityNotice,
      onRetry: () => void media.retryQuality(),
    };
  }

  const inviteUrl =
    session.invite && typeof window !== "undefined"
      ? `${location.origin}/join/${session.invite}`
      : "";
  const header: ComponentProps<typeof RoomHeader> = {
    expanded: fullscreen.expanded,
    title: room?.title,
    connected:
      session.status === "Conectado" && !session.removed && !room?.closed,
    statusText: room?.closed ? "Sala encerrada" : session.status,
    inviteUrl,
    active: isConnected,
    settings: panels.settingsVisible,
    onSettings: panels.toggleSettings,
    settingsToggle: panels.settingsToggle,
  };
  const toolbar: ComponentProps<typeof RoomToolbar> = {
    expanded: fullscreen.expanded,
    watch: room?.watch,
    connected: isConnected,
    participantCount:
      room?.participants.filter((participant) => participant.online).length ??
      0,
    error: session.error,
    fullscreenError: fullscreen.error,
    fullscreenFallback: fullscreen.fallback,
    mediaError: media.error,
    qualityNotice: media.qualityNotice,
    ownerAwayUntil: room?.ownerAwayUntil,
    status: session.status,
    removed: session.removed,
    closed: room?.closed,
    hasAccess: !!join,
  };
  const presentationRequests = isOwner
    ? (room?.participants.filter((participant) =>
        participant.online && room.requests.includes(participant.id),
      ) ?? [])
    : [];
  const firstRequest = presentationRequests[0];

  async function viewPresentationRequests() {
    if (fullscreen.expanded) await fullscreen.toggle();
    panels.showPeople();
  }

  const stage: ComponentProps<typeof RoomStage> = {
    expanded: fullscreen.expanded,
    stream: isSelfPresenting
      ? media.localScreen
      : media.remoteScreens[presenterId ?? ""],
    presentation,
    present: commands.present,
    connectionFailed:
      !!presentation.presenter &&
      media.connections[presentation.presenter.id] === "falha",
    onRetryMedia: media.retry,
    playerControls: controls,
    chatVisible: panels.chatVisible,
    previews,
    error: session.error,
    presentationRequest: firstRequest
      ? {
          name: firstRequest.name,
          additionalCount: presentationRequests.length - 1,
          canApprove: !presenterId,
          busy: commands.busy,
          connected: isConnected,
          error: session.error,
          onApprove: () => commands.grantPresentation(firstRequest.id),
          onViewRequests: () => void viewPresentationRequests(),
        }
      : undefined,
  };
  const sidebar: ComponentProps<typeof RoomSidebar> = {
    expanded: fullscreen.expanded,
    visible:
      panels.chatVisible || (panels.settingsVisible && !fullscreen.expanded),
    settingsVisible: panels.settingsVisible,
    tab: panels.tab,
    requestCount: isOwner ? (room?.requests.length ?? 0) : 0,
    onCloseChat: panels.closeChat,
    onSelectTab: panels.selectTab,
    settings: {
      panelRef: panels.settingsPanel,
      active: isConnected,
      busy: commands.busy,
      owner: isOwner,
      onClose: panels.closeSettings,
      onReconnect: media.retry,
      onRotateInvite: commands.rotateInvite,
      onCloseRoom: commands.closeRoom,
    },
    chat: {
      messages: room?.messages ?? [],
      pending: session.pending,
      selfId,
      expanded: fullscreen.expanded,
      active: isConnected,
      text: panels.draft,
      setText: panels.setDraft,
      bottom,
      onSend: session.send,
    },
    participants: {
      room,
      selfId,
      owner: isOwner,
      busy: commands.busy,
      onStopPresentation: commands.stopPresentation,
      onGrantPresentation: commands.grantPresentation,
      onRemoveParticipant: commands.removeParticipant,
    },
  };

  function getAccessFailure() {
    if (session.removed) {
      return {
        code: "Sala encerrada",
        title: "Este encontro terminou.",
        description: session.error || "A sala foi encerrada pelo anfitrião.",
      };
    }
    if (!session.access.missing && !session.access.isError) return null;
    return {
      code: "Sala privada",
      title: "Não foi possível acessar a sala.",
      description: session.access.missing
        ? "Abra o link de convite para entrar ou volte ao início para criar uma sala."
        : readable(session.access.error),
      onRetry: session.access.isError
        ? () => {
            void session.access.refetch();
          }
        : undefined,
    };
  }

  return {
    accessFailure: getAccessFailure(),
    layout: {
      element,
      portal,
      setPortal,
      expanded: fullscreen.expanded,
      rotated: fullscreen.rotated,
    },
    extension: { socket, room, selfId },
    header,
    toolbar,
    stage,
    sidebar,
    remoteAudio: media.remoteAudio,
  };
}
