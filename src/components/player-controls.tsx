"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowsIn,
  ArrowsOut,
  ChatCircle,
  SpeakerHigh,
  SpeakerSlash,
  Stop,
  MonitorArrowUp,
  PhoneDisconnect,
  PictureInPicture,
} from "@phosphor-icons/react";
import {
  MicrophonePopover,
  type MicrophoneOptions,
} from "./microphone-popover";
import {
  PlayerSettingsPopover,
  type PlayerSettings,
} from "./player-settings-popover";
export interface PlayerActions {
  expanded: boolean;
  native: boolean;
  supported: boolean;
  chatVisible: boolean;
  onFullscreen: () => void;
  onChat: () => void;
  onLeave?: () => void;
  leaveDisabled?: boolean;
  presentation?: {
    label: string;
    stopping: boolean;
    disabled: boolean;
    onClick: () => void;
  };
  microphone?: MicrophoneOptions;
  settings?: PlayerSettings;
}
type Props = {
  actions: PlayerActions;
  volume?: number;
  muted?: boolean;
  audioDisabled?: boolean;
  onVolume?: (value: number) => void;
  onMute?: () => void;
  pictureInPicture?: {
    active: boolean;
    disabled: boolean;
    onToggle: () => void;
  };
  children?: ReactNode;
};
const control =
  "flex size-10 shrink-0 items-center justify-center rounded text-white/85 hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-35";
export function PlayerControls({
  actions,
  volume = 1,
  muted = false,
  audioDisabled = false,
  onVolume,
  onMute,
  pictureInPicture,
  children,
}: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true),
    [openPopovers, setOpenPopovers] = useState({
      microphone: false,
      settings: false,
    });
  const popoverOpen = openPopovers.microphone || openPopovers.settings;
  useEffect(() => {
    setVisible(true);
    if (!actions.expanded || popoverOpen) return;
    const stage = bar.current?.closest('[aria-label="Palco principal"]');
    if (!stage) return;
    let timer: ReturnType<typeof setTimeout>;
    const show = () => {
      setVisible(true);
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!bar.current?.contains(document.activeElement)) setVisible(false);
      }, 2500);
    };
    for (const event of [
      "pointermove",
      "pointerdown",
      "keydown",
      "focusin",
      "focusout",
    ])
      stage.addEventListener(event, show);
    show();
    return () => {
      clearTimeout(timer);
      for (const event of [
        "pointermove",
        "pointerdown",
        "keydown",
        "focusin",
        "focusout",
      ])
        stage.removeEventListener(event, show);
    };
  }, [actions.expanded, popoverOpen]);
  const fullscreenLabel = actions.expanded
    ? actions.native
      ? "Sair da tela cheia"
      : "Sair do modo expandido"
    : actions.supported
      ? "Tela cheia"
      : "Expandir palco";
  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label="Controles do player"
      className={[
        "pointer-events-none absolute inset-x-0 bottom-0 z-10 flex min-w-0 flex-wrap items-center gap-1",
        "max-[420px]:[&_button]:size-9 max-[380px]:gap-0.5 max-[380px]:[&_button]:size-8",
        "bg-gradient-to-t from-black/90 via-black/65 to-transparent pt-8 text-white sm:gap-2",
        "pl-[max(8px,env(safe-area-inset-left))] pr-[max(8px,env(safe-area-inset-right))]",
        "pb-[max(8px,env(safe-area-inset-bottom))]",
        "group-data-[rotated=true]/room:pl-[max(8px,env(safe-area-inset-top))]",
        "group-data-[rotated=true]/room:pr-[max(8px,env(safe-area-inset-bottom))]",
        "group-data-[rotated=true]/room:pb-[max(8px,env(safe-area-inset-left))]",
        "transition-opacity motion-reduce:transition-none",
        visible
          ? "opacity-100 [&>*]:pointer-events-auto"
          : "opacity-0 [&>*]:pointer-events-none focus-within:opacity-100 focus-within:[&>*]:pointer-events-auto",
      ].join(" ")}
    >
      {children}
      {onVolume && (
        <div className="flex shrink-0 items-center gap-1">
          <button
            aria-label={
              muted ? "Ativar som da transmissão" : "Silenciar transmissão"
            }
            title={
              audioDisabled
                ? "Esta transmissão está sem áudio"
                : muted
                  ? "Ativar som"
                  : "Silenciar"
            }
            disabled={audioDisabled}
            className={control}
            onClick={onMute}
          >
            {muted || audioDisabled ? (
              <SpeakerSlash size={21} />
            ) : (
              <SpeakerHigh size={21} />
            )}
          </button>
          <input
            aria-label="Volume da transmissão"
            type="range"
            min="0"
            max="100"
            step="1"
            value={muted ? 0 : Math.round(volume * 100)}
            disabled={audioDisabled}
            onChange={(event) => onVolume(Number(event.target.value) / 100)}
            className="h-10 w-12 max-[420px]:w-10 max-[380px]:h-8 max-[380px]:w-8 cursor-pointer accent-accent disabled:cursor-default disabled:opacity-35 sm:w-24"
          />
        </div>
      )}
      {actions.microphone && (
        <MicrophonePopover
          microphone={actions.microphone}
          onOpenChange={(open) =>
            setOpenPopovers((previous) => ({ ...previous, microphone: open }))
          }
        />
      )}
      {actions.presentation && (
        <button
          aria-label={actions.presentation.label}
          title={actions.presentation.label}
          disabled={actions.presentation.disabled}
          className={`${control} ${actions.presentation.stopping ? "text-accent" : ""}`}
          onClick={actions.presentation.onClick}
        >
          {actions.presentation.stopping ? (
            <Stop size={20} />
          ) : (
            <MonitorArrowUp size={21} />
          )}
        </button>
      )}
      <div className="min-w-0 flex-1" />
      {actions.settings && (
        <PlayerSettingsPopover
          settings={actions.settings}
          onOpenChange={(open) =>
            setOpenPopovers((previous) => ({ ...previous, settings: open }))
          }
        />
      )}
      <button
        aria-label={actions.chatVisible ? "Ocultar chat" : "Mostrar chat"}
        title={actions.chatVisible ? "Ocultar chat" : "Mostrar chat"}
        aria-pressed={actions.chatVisible}
        aria-controls="room-sidebar"
        className={control}
        onClick={actions.onChat}
      >
        <ChatCircle size={21} />
      </button>
      {actions.onLeave && (
        <button
          aria-label="Sair"
          title="Sair da sala"
          disabled={actions.leaveDisabled}
          className={`${control} text-[#efbbc5] hover:bg-[#593d43]/60`}
          onClick={actions.onLeave}
        >
          <PhoneDisconnect size={21} />
        </button>
      )}
      {pictureInPicture && (
        <button
          aria-label={
            pictureInPicture.active
              ? "Sair do Picture-in-Picture"
              : "Picture-in-Picture"
          }
          title={
            pictureInPicture.active ? "Voltar ao player" : "Picture-in-Picture"
          }
          aria-pressed={pictureInPicture.active}
          disabled={pictureInPicture.disabled}
          className={`${control} ${pictureInPicture.active ? "text-accent" : ""}`}
          onClick={pictureInPicture.onToggle}
        >
          <PictureInPicture
            size={21}
            weight={pictureInPicture.active ? "fill" : "regular"}
          />
        </button>
      )}
      <button
        aria-label={fullscreenLabel}
        title={fullscreenLabel}
        className={control}
        onClick={actions.onFullscreen}
      >
        {actions.expanded ? <ArrowsIn size={21} /> : <ArrowsOut size={21} />}
      </button>
    </div>
  );
}
