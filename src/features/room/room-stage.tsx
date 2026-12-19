import type { ComponentProps } from "react";
import { ArrowUpRight, MonitorArrowUp } from "@phosphor-icons/react";
import {
  ChatNotifications,
  useChatNotifications,
} from "@/components/chat-notifications";
import { MediaVideo } from "@/components/media-video";
import {
  PlayerControls,
  type PlayerActions,
} from "@/components/player-controls";
import { button, secondaryButton, ErrorBox } from "@/components/ui";
import {
  canStartPresentation,
  getPresentationLabel,
  getPresentationPlaceholder,
  type PresentationState,
} from "./presentation-model";
import { PresentationRequestNotice } from "./presentation-request-notice";

type Props = {
  expanded: boolean;
  stream: MediaStream | null | undefined;
  presentation: PresentationState;
  present: () => void;
  connectionFailed: boolean;
  onRetryMedia: () => void;
  playerControls: PlayerActions;
  chatVisible: boolean;
  previews: ReturnType<typeof useChatNotifications>["previews"];
  presentationRequest?: ComponentProps<typeof PresentationRequestNotice>;
  error?: string;
};

export function RoomStage({
  expanded,
  stream,
  presentation,
  present,
  connectionFailed,
  onRetryMedia,
  playerControls,
  chatVisible,
  previews,
  presentationRequest,
  error,
}: Props) {
  const {
    presenter,
    isSelfPresenting,
    hasRequested,
    isBusy,
    isConnected,
    supportsCapture,
  } = presentation;
  const hasVideoSession =
    !!presentation.presenterId && (!isSelfPresenting || !!stream);
  const placeholder = getPresentationPlaceholder(presentation);
  const label = getPresentationLabel(presentation);
  const pendingControl = !stream ? playerControls.presentation : undefined;
  const controls = pendingControl
    ? { ...playerControls, presentation: undefined }
    : playerControls;

  return (
    <section
      aria-label="Palco principal"
      className={`relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-[#0c0e10] min-h-0 ${expanded ? "" : "rounded-md border border-line"}`}
    >
      {hasVideoSession && (
        <div className="absolute inset-0">
          <MediaVideo
            key={presentation.presenterId}
            stream={stream}
            local={isSelfPresenting}
            controls={controls}
          />
        </div>
      )}
      {!stream && (
        <div className="relative z-[1] max-h-full max-w-sm overflow-y-auto px-5 py-16 text-center">
          <MonitorArrowUp
            size={34}
            weight="light"
            className="mx-auto mb-5 text-muted"
          />
          <h2 className="text-xl font-medium tracking-[-.025em]">
            {placeholder.title}
          </h2>
          <p
            role={hasRequested ? "status" : undefined}
            className="mt-3 text-sm leading-6 text-muted"
          >
            {placeholder.description}
          </p>
          {expanded && error && (
            <div className="mt-4">
              <ErrorBox>{error}</ErrorBox>
            </div>
          )}
          {isConnected && !supportsCapture && (
            <p className="mt-5 text-sm leading-6 text-[#e1c9a4]">
              Este navegador não permite compartilhar tela. Você pode acompanhar
              o palco, usar o chat e a sincronização pela extensão.
            </p>
          )}
          {(canStartPresentation(presentation) || pendingControl) && (
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {canStartPresentation(presentation) && (
                <button
                  disabled={isBusy || (hasRequested && !isSelfPresenting)}
                  className={button}
                  onClick={present}
                >
                  {label}
                  {!isBusy && !hasRequested && <ArrowUpRight size={16} />}
                </button>
              )}
              {pendingControl && (
                <button
                  className={isSelfPresenting ? secondaryButton : button}
                  disabled={pendingControl.disabled}
                  onClick={pendingControl.onClick}
                >
                  {pendingControl.label}
                </button>
              )}
            </div>
          )}
          {presenter && !isSelfPresenting && connectionFailed && (
            <button
              className="mt-5 min-h-11 text-sm text-accent underline underline-offset-4"
              onClick={onRetryMedia}
            >
              Tentar conectar mídia novamente
            </button>
          )}
        </div>
      )}
      {!hasVideoSession && <PlayerControls actions={controls} />}
      {!chatVisible && isConnected && <ChatNotifications previews={previews} />}
      {presentationRequest && (
        <PresentationRequestNotice {...presentationRequest} />
      )}
    </section>
  );
}
